// /api/v1/reports  (FR-RPT-01 to FR-RPT-03)
const express = require('express');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { sendReport, php, fmtDate } = require('../lib/pdf');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// ?from=YYYY-MM-DD&to=YYYY-MM-DD
function range(req, res) {
  const { from, to } = req.query;
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(from || '') && /^\d{4}-\d{2}-\d{2}$/.test(to || '');
  if (!ok || from > to) {
    res.status(400).json({ message: 'Choose a valid date range.' });
    return null;
  }
  return { from, to, a: from + ' 00:00:00', z: to + ' 23:59:59' };
}

// GET /reports/dashboard  (staff, admin)
router.get('/dashboard', roleRequired('staff', 'admin'), U.wrap(async (req, res) => {
  const [[counts]] = await db.query(`
    SELECT (SELECT COUNT(*) FROM Bookings) AS total_bookings,
           (SELECT COUNT(*) FROM Vehicles WHERE is_removed=0 AND status='Available') AS available_vehicles,
           (SELECT COUNT(*) FROM Vehicles WHERE is_removed=0) AS total_vehicles,
           (SELECT COUNT(*) FROM Agreement WHERE status='Ongoing') AS ongoing_rentals,
           (SELECT COUNT(*) FROM Agreement WHERE status='Overdue') AS overdue_rentals`);
  const [fleetRows] = await db.query('SELECT status, COUNT(*) n FROM Vehicles WHERE is_removed=0 GROUP BY status');
  const fleet = {};
  fleetRows.forEach((r) => { fleet[r.status] = r.n; });

  const [up] = await db.query(B.BOOKING_SELECT + " WHERE b.status='Approved' AND b.pickup_date <= NOW() + INTERVAL 3 DAY ORDER BY b.pickup_date");
  const [due] = await db.query(B.BOOKING_SELECT + " WHERE b.status='Ongoing' AND a.dropoff IS NULL AND b.dropoff_date <= NOW() + INTERVAL 2 DAY ORDER BY b.dropoff_date");
  const [recent] = await db.query(B.BOOKING_SELECT + ' ORDER BY b.created_at DESC, b.booking_id DESC LIMIT 6');

  res.json(Object.assign({}, counts, {
    fleet,
    upcoming_pickups: await Promise.all(up.map(B.mapBooking)),
    due_returns: await Promise.all(due.map(B.mapBooking)),
    recent: await Promise.all(recent.map(B.mapBooking))
  }));
}));

// GET /reports/sales?from=&to=[&format=pdf]  (admin) - grouped by payment method (FR-RPT-02)
router.get('/sales', roleRequired('admin'), U.wrap(async (req, res) => {
  const r = range(req, res);
  if (!r) return;
  const [rows] = await db.query(
    `SELECT p.*, b.booking_id, b.ref AS booking_ref FROM Payments p
     JOIN Agreement a ON a.agreement_id = p.Agreement_agreement_id
     JOIN Bookings b ON b.booking_id = a.Bookings_booking_id
     WHERE p.status='Paid' AND p.paid_on BETWEEN ? AND ? ORDER BY p.paid_on DESC`, [r.a, r.z]);

  const methods = {};
  let collected = 0, refunds = 0, deposits = 0;
  rows.forEach((p) => {
    const amt = Number(p.amount);
    const refund = p.type === 'Deposit Refund';
    if (!methods[p.method]) methods[p.method] = { method: p.method, count: 0, amount: 0 };
    methods[p.method].count++;
    methods[p.method].amount = U.money(methods[p.method].amount + (refund ? -amt : amt));
    if (refund) refunds += amt; else collected += amt;
    if (p.type === 'Security Deposit') deposits += amt;
  });
  const report = {
    from: r.from, to: r.to,
    rows: rows.map((p) => Object.assign(B.mapPayment(p), { booking_ref: p.booking_ref })),
    by_method: Object.values(methods).sort((x, y) => y.amount - x.amount),
    gross: U.money(collected), refunds: U.money(refunds), deposits: U.money(deposits),
    net: U.money(collected - refunds)
  };

  if (req.query.format !== 'pdf') return res.json(report);
  sendReport(res, `ArkilaHub-sales-${r.from}-to-${r.to}.pdf`, 'SALES AND REVENUE REPORT', r.from, r.to,
    [
      { label: 'Net revenue', value: php(report.net) },
      { label: 'Total collected', value: php(report.gross) },
      { label: 'Deposits refunded', value: php(report.refunds) },
      { label: 'Transactions', value: String(rows.length) }
    ],
    [
      {
        title: 'By payment method',
        columns: [{ label: 'Method', width: 215 }, { label: 'Transactions', width: 150, align: 'right' }, { label: 'Net amount', width: 150, align: 'right' }],
        rows: report.by_method.map((m) => [m.method, m.count, php(m.amount)]),
        total: ['Total', rows.length, php(report.net)]
      },
      {
        title: 'Transactions',
        columns: [{ label: 'Date', width: 80 }, { label: 'Receipt', width: 95 }, { label: 'Booking', width: 95 },
          { label: 'Type', width: 110 }, { label: 'Method', width: 55 }, { label: 'Amount', width: 80, align: 'right' }],
        rows: report.rows.map((p) => [fmtDate(p.paid_on), p.receipt_no, p.booking_ref, p.type, p.method,
          php(p.type === 'Deposit Refund' ? -p.amount : p.amount)])
      }
    ]);
}));

// GET /reports/maintenance?from=&to=[&format=pdf]  (admin) - cost per vehicle (FR-RPT-03)
router.get('/maintenance', roleRequired('admin'), U.wrap(async (req, res) => {
  const r = range(req, res);
  if (!r) return;
  const [rows] = await db.query(
    `SELECT m.*, v.brand, v.model, v.plate_no, v.photo_url FROM Maintenance m
     JOIN Vehicles v ON v.vehicle_id = m.Vehicles_vehicle_id
     WHERE m.service_date BETWEEN ? AND ? ORDER BY m.service_date DESC`, [r.a, r.z]);

  const per = {};
  rows.forEach((m) => {
    const k = m.Vehicles_vehicle_id;
    if (!per[k]) per[k] = { vehicle: { vehicle_id: k, brand: m.brand, model: m.model, plate_no: m.plate_no, photo_url: m.photo_url }, count: 0, cost: 0 };
    per[k].count++;
    per[k].cost = U.money(per[k].cost + Number(m.cost));
  });
  const report = {
    from: r.from, to: r.to,
    rows: rows.map((m) => ({
      maintenance_id: m.maintenance_id, vehicle_id: m.Vehicles_vehicle_id, service_date: U.toIso(m.service_date),
      description: m.description, cost: Number(m.cost), done: !!m.done, recorded_by: m.recorded_by,
      vehicle: { vehicle_id: m.Vehicles_vehicle_id, brand: m.brand, model: m.model, plate_no: m.plate_no, photo_url: m.photo_url }
    })),
    per_vehicle: Object.values(per).sort((x, y) => y.cost - x.cost),
    total: U.money(rows.reduce((s, m) => s + Number(m.cost), 0))
  };

  if (req.query.format !== 'pdf') return res.json(report);
  sendReport(res, `ArkilaHub-maintenance-${r.from}-to-${r.to}.pdf`, 'VEHICLE MAINTENANCE COST REPORT', r.from, r.to,
    [
      { label: 'Total maintenance cost', value: php(report.total) },
      { label: 'Entries', value: String(rows.length) },
      { label: 'Vehicles serviced', value: String(report.per_vehicle.length) }
    ],
    [
      {
        title: 'Cost per vehicle',
        columns: [{ label: 'Vehicle', width: 215 }, { label: 'Plate No.', width: 110 }, { label: 'Entries', width: 80, align: 'right' }, { label: 'Total cost', width: 110, align: 'right' }],
        rows: report.per_vehicle.map((x) => [x.vehicle.brand + ' ' + x.vehicle.model, x.vehicle.plate_no, x.count, php(x.cost)]),
        total: ['Total', '', rows.length, php(report.total)]
      },
      {
        title: 'Maintenance entries',
        columns: [{ label: 'Date', width: 80 }, { label: 'Vehicle', width: 110 }, { label: 'Description', width: 225 }, { label: 'Cost', width: 100, align: 'right' }],
        rows: report.rows.map((m) => [fmtDate(m.service_date), m.vehicle.brand + ' ' + m.vehicle.model, m.description, php(m.cost)])
      }
    ]);
}));

module.exports = router;
