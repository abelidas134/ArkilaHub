const express = require('express');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

function toIso(x) { return x ? new Date(x).toISOString() : null; }

function mapVehicle(v) {
  return {
    vehicle_id: v.vehicle_id,
    plate_no: v.plate_no,
    brand: v.brand,
    model: v.model,
    type: v.type,
    year: v.year,
    seats: v.seats,
    transmission: v.transmission,
    fuel_type: v.fuel_type,
    daily_rate: Number(v.daily_rate),
    security_deposit: Number(v.security_deposit),
    late_fee: Number(v.late_fee),
    km_limit: v.km_limit,
    status: v.status,
    photo_url: v.photo_url,
    rating: v.rating ? Number(v.rating) : null,
    reviews: v.reviews
  };
}

async function expandSimple(b) {
  const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [b.vehicle_id]);
  const [[u]] = await db.query('SELECT * FROM users WHERE user_id=?', [b.user_id]);
  return {
    booking_id: b.booking_id,
    ref: b.ref,
    status: b.status,
    rental_status: b.rental_status,
    payment_status: b.payment_status,
    pickup_date: toIso(b.pickup_date),
    return_date: toIso(b.return_date),
    created_at: toIso(b.created_at),
    total_fee: Number(b.total_fee),
    deposit: Number(b.deposit),
    paid_amount: Number(b.paid_amount),
    amount_due: Math.max(0, Number(b.total_fee) + Number(b.deposit) - Number(b.paid_amount)),
    vehicle: v ? mapVehicle(v) : null,
    customer: u ? {
      user_id: u.user_id,
      full_name: u.first_name + ' ' + u.last_name,
      email: u.email,
      phone: u.phone
    } : null
  };
}

router.get('/dashboard', authRequired, roleRequired('staff','admin'), async (req, res) => {
  try {
    const [[{ total_bookings }]] = await db.query('SELECT COUNT(*) total_bookings FROM bookings');
    const [[{ available }]] = await db.query("SELECT COUNT(*) available FROM vehicles WHERE status='Available'");
    const [[{ total_vehicles }]] = await db.query('SELECT COUNT(*) total_vehicles FROM vehicles');
    const [[{ ongoing }]] = await db.query("SELECT COUNT(*) ongoing FROM bookings WHERE status='Ongoing' AND (rental_status IS NULL OR rental_status<>'Overdue')");
    const [[{ overdue }]] = await db.query("SELECT COUNT(*) overdue FROM bookings WHERE rental_status='Overdue'");
    const [fleetRows] = await db.query('SELECT status, COUNT(*) n FROM vehicles GROUP BY status');
    const fleet = {};
    fleetRows.forEach(r => { fleet[r.status] = r.n; });

    const now = Date.now();
    const DAY = 86400000;
    const [upcoming] = await db.query(
      "SELECT * FROM bookings WHERE status='Approved' AND pickup_date BETWEEN ? AND ? ORDER BY pickup_date",
      [new Date(now), new Date(now + 3 * DAY)]
    );
    const [due] = await db.query(
      "SELECT * FROM bookings WHERE status='Ongoing' AND return_date <= ? ORDER BY return_date",
      [new Date(now + 2 * DAY)]
    );
    const [recent] = await db.query('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 6');

    res.json({
      total_bookings,
      available_vehicles: available,
      total_vehicles,
      ongoing_rentals: ongoing,
      overdue_rentals: overdue,
      fleet,
      upcoming_pickups: await Promise.all(upcoming.map(expandSimple)),
      due_returns: await Promise.all(due.map(expandSimple)),
      recent: await Promise.all(recent.map(expandSimple))
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/sales', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const from = req.query.from;
    const to = req.query.to;
    const [rows] = await db.query(
      `SELECT p.*, b.ref booking_ref FROM payments p JOIN bookings b ON b.booking_id=p.booking_id
       WHERE p.status='Paid' AND p.paid_on BETWEEN ? AND ?`,
      [from + ' 00:00:00', to + ' 23:59:59']
    );
    const methods = {};
    let collected = 0;
    let refunds = 0;
    let deposits = 0;
    rows.forEach(p => {
      const sign = p.type === 'Deposit Refund' ? -1 : 1;
      if (!methods[p.method]) methods[p.method] = { method: p.method, count: 0, amount: 0 };
      methods[p.method].count++;
      methods[p.method].amount += sign * Number(p.amount);
      if (sign < 0) refunds += Number(p.amount); else collected += Number(p.amount);
      if (p.type === 'Security Deposit') deposits += Number(p.amount);
    });
    res.json({
      from,
      to,
      rows: rows.map(p => ({
        payment_id: p.payment_id,
        booking_id: p.booking_id,
        booking_ref: p.booking_ref,
        receipt_no: p.receipt_no,
        type: p.type,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        paid_on: toIso(p.paid_on)
      })),
      by_method: Object.values(methods),
      gross: collected,
      refunds,
      deposits,
      net: collected - refunds
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/maintenance', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const from = req.query.from;
    const to = req.query.to;
    const [rows] = await db.query(
      `SELECT m.*, v.brand, v.model, v.plate_no, v.photo_url FROM maintenance m
       JOIN vehicles v ON v.vehicle_id=m.vehicle_id
       WHERE m.service_date BETWEEN ? AND ?`,
      [from + ' 00:00:00', to + ' 23:59:59']
    );
    const per = {};
    rows.forEach(m => {
      const key = m.vehicle_id;
      if (!per[key]) {
        per[key] = {
          vehicle: { vehicle_id: m.vehicle_id, brand: m.brand, model: m.model, plate_no: m.plate_no, photo_url: m.photo_url },
          count: 0,
          cost: 0
        };
      }
      per[key].count++;
      per[key].cost += Number(m.cost);
    });
    const perVehicle = Object.values(per).sort((a, b) => b.cost - a.cost);
    const total = rows.reduce((s, m) => s + Number(m.cost), 0);
    res.json({
      from,
      to,
      rows: rows.map(m => ({
        maintenance_id: m.maintenance_id,
        vehicle_id: m.vehicle_id,
        service_date: toIso(m.service_date),
        description: m.description,
        cost: Number(m.cost),
        done: !!m.done,
        recorded_by: m.recorded_by,
        vehicle: { vehicle_id: m.vehicle_id, brand: m.brand, model: m.model, plate_no: m.plate_no, photo_url: m.photo_url }
      })),
      per_vehicle: perVehicle,
      total
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;