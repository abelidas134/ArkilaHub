const express = require('express');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');
const { conflict } = require('./vehicles');
const L = require('../lib/bookings');

const router = express.Router();
router.use(authRequired);

function fail(res, e) {
  console.error(e);
  res.status(500).json({ message: 'Server error' });
}

async function reload(id) {
  const [[b]] = await db.query('SELECT * FROM bookings WHERE booking_id=?', [id]);
  return L.mapBooking(b);
}

// GET /bookings  (customers: own, staff/admin: all; ?userId= to filter)
router.get('/', async (req, res) => {
  try {
    const f = req.query;
    let sql = 'SELECT b.* FROM bookings b JOIN users u ON u.user_id=b.user_id WHERE 1=1';
    const args = [];
    if (!L.isStaff(req.user)) { sql += ' AND b.user_id=?'; args.push(req.user.user_id); }
    else if (f.userId) { sql += ' AND b.user_id=?'; args.push(Number(f.userId)); }
    if (f.status) { sql += ' AND b.status=?'; args.push(f.status); }
    if (f.vehicle_id) { sql += ' AND b.vehicle_id=?'; args.push(Number(f.vehicle_id)); }
    if (f.search) {
      sql += ' AND CONCAT(b.ref," ",u.first_name," ",u.last_name) LIKE ?';
      args.push('%' + f.search + '%');
    }
    sql += ' ORDER BY b.created_at DESC';
    const [rows] = await db.query(sql, args);
    res.json(await Promise.all(rows.map(L.mapBooking)));
  } catch (e) { fail(res, e); }
});

// GET /bookings/:id
router.get('/:id', async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    res.json(await L.mapBooking(b));
  } catch (e) { fail(res, e); }
});

// POST /bookings  -> approved automatically, or declined if the dates overlap (FR-BKG-02 to 04)
router.post('/', async (req, res) => {
  try {
    const d = req.body;
    const userId = L.isStaff(req.user) && d.user_id ? Number(d.user_id) : req.user.user_id;
    const pickup = new Date(d.pickup_date);
    const ret = new Date(d.return_date);

    const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [d.vehicle_id]);
    if (!v) return res.status(404).json({ message: 'Vehicle not found.' });
    if (isNaN(pickup) || isNaN(ret)) return res.status(400).json({ message: 'The pick-up and return dates are required.' });
    if (pickup.getTime() < Date.now() - 60 * 1000) return res.status(400).json({ message: 'The pick-up date and time cannot be in the past.' });
    if (ret <= pickup) return res.status(400).json({ message: 'The return date and time must be after the pick-up.' });
    if (Number(d.passengers) > v.seats) return res.status(400).json({ message: 'This vehicle only seats ' + v.seats + ' people.' });

    // the price is always worked out here, never taken from the screen
    const days = Math.max(1, Math.ceil((ret - pickup) / L.DAY));
    const total = L.money(Number(v.daily_rate) * days);
    const problem = await conflict(v.vehicle_id, pickup, ret);
    const ok = !problem;
    const now = new Date();

    const [r] = await db.query(
      `INSERT INTO bookings (ref,user_id,vehicle_id,pickup_location,dropoff_location,pickup_date,return_date,passengers,notes,
         driver_full_name,driver_phone,driver_address,driver_license_no,driver_license_expiry,
         status,rental_status,payment_status,daily_rate,days,total_fee,deposit,paid_amount,approved_at,decline_reason)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'Unpaid',?,?,?,?,0,?,?)`,
      ['TMP-' + Date.now() + Math.random().toString(36).slice(2, 6), userId, v.vehicle_id, d.pickup_location, d.dropoff_location, pickup, ret,
        Number(d.passengers) || 1, d.notes || '', d.full_name, d.phone, d.address, d.license_no, d.license_expiry || null,
        ok ? 'Approved' : 'Declined', ok ? 'Reserved' : null, v.daily_rate, days, total, v.security_deposit,
        ok ? now : null, ok ? null : problem]
    );
    await db.query('UPDATE bookings SET ref=?, agreement_no=? WHERE booking_id=?',
      [L.no('BK', r.insertId), ok ? L.no('RA', r.insertId) : null, r.insertId]);
    res.json(await reload(r.insertId));
  } catch (e) { fail(res, e); }
});

// PATCH /bookings/:id/cancel  (FR-BKG-06, FR-BKG-08)
router.patch('/:id/cancel', async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    const byStaff = L.isStaff(req.user);
    if (b.status !== 'Approved') return res.status(400).json({ message: 'Only approved bookings that have not started can be cancelled.' });
    if (!byStaff && new Date(b.pickup_date).getTime() <= Date.now()) {
      return res.status(400).json({ message: 'Bookings can only be cancelled before the pick-up date.' });
    }
    await db.query("UPDATE bookings SET status='Cancelled', rental_status=NULL, cancel_reason=? WHERE booking_id=?",
      [req.body.reason || (byStaff ? 'Cancelled by staff' : 'Cancelled by customer'), b.booking_id]);
    await db.query("UPDATE vehicles SET status='Available' WHERE vehicle_id=? AND status='Reserved'", [b.vehicle_id]);
    res.json(await reload(b.booking_id));
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/extensions  (FR-BKG-07) -> { extension, booking }
router.post('/:id/extensions', async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    if (!['Approved', 'Ongoing'].includes(b.status)) return res.status(400).json({ message: 'Only approved or ongoing bookings can be extended.' });
    const newDate = new Date(req.body.return_date);
    if (isNaN(newDate) || newDate <= new Date(b.return_date)) {
      return res.status(400).json({ message: 'The new return date must be after the current return date.' });
    }

    const problem = await conflict(b.vehicle_id, b.return_date, newDate, b.booking_id);
    const ext = { requested_at: new Date().toISOString(), old_return: L.toIso(b.return_date), new_return: newDate.toISOString() };
    const list = L.parseJson(b.extensions) || [];

    if (problem) {
      ext.status = 'Declined';
      ext.reason = problem;
      list.push(ext);
      await db.query('UPDATE bookings SET extensions=? WHERE booking_id=?', [JSON.stringify(list), b.booking_id]);
    } else {
      const newDays = Math.max(1, Math.ceil((newDate - new Date(b.pickup_date)) / L.DAY));
      const rate = Number(b.daily_rate);
      ext.status = 'Approved';
      ext.extra_fee = L.money((newDays - b.days) * rate);
      list.push(ext);
      await db.query(
        `UPDATE bookings SET days=?, total_fee=?, return_date=?, extensions=?,
           payment_status=IF(? > 0 AND payment_status='Paid','Unpaid',payment_status),
           rental_status=IF(rental_status='Overdue' AND ? > NOW(),'Ongoing',rental_status)
         WHERE booking_id=?`,
        [newDays, L.money(newDays * rate), newDate, JSON.stringify(list), ext.extra_fee, newDate, b.booking_id]
      );
    }
    res.json({ extension: ext, booking: await reload(b.booking_id) });
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/pickup  (FR-PAY-05) body: { at, fuel, mileage, condition, staff }
router.post('/:id/pickup', roleRequired('staff', 'admin'), async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    if (b.status !== 'Approved') return res.status(400).json({ message: 'Pick-up can only be recorded for an approved booking.' });
    if ((await L.sumPaid(b.booking_id, ['Security Deposit'])) < Number(b.deposit)) {
      return res.status(400).json({ message: 'The security deposit is not paid yet. Record the payment first.' });
    }
    await db.query("UPDATE bookings SET pickup_record=?, status='Ongoing', rental_status='Ongoing' WHERE booking_id=?",
      [JSON.stringify(req.body), b.booking_id]);
    await db.query("UPDATE vehicles SET status='Rented' WHERE vehicle_id=?", [b.vehicle_id]);
    res.json(await reload(b.booking_id));
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/return  (FR-PAY-06, 07, 09) body: { at, fuel, mileage, condition, damages, damage_cost, needs_maintenance, staff }
// Step 1 of 2: saves the return and the charges. Step 2 is /settle.
router.post('/:id/return', roleRequired('staff', 'admin'), async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    if (b.status !== 'Ongoing' || b.return_record) return res.status(400).json({ message: 'Only ongoing rentals can be returned.' });
    const rec = req.body;
    if (isNaN(new Date(rec.at))) return res.status(400).json({ message: 'The return date and time are required.' });
    if (Number(rec.damage_cost || 0) < 0) return res.status(400).json({ message: 'The damage cost cannot be negative.' });

    const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [b.vehicle_id]);
    const charges = L.computeReturnCharges(b, v, rec);
    await db.query("UPDATE bookings SET return_record=?, charges=?, rental_status='Returned', invoice_no=? WHERE booking_id=?",
      [JSON.stringify(rec), JSON.stringify(charges), L.no('INV', b.booking_id), b.booking_id]);
    await db.query('UPDATE vehicles SET status=? WHERE vehicle_id=?', [rec.needs_maintenance ? 'Under Maintenance' : 'Available', b.vehicle_id]);
    res.json(await reload(b.booking_id));
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/settle  body: { method }
// Step 2 of 2: records the deposit refund or the balance payment, then closes the rental.
router.post('/:id/settle', roleRequired('staff', 'admin'), async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    const c = L.parseJson(b.charges);
    if (b.status !== 'Ongoing' || !b.return_record || !c) return res.status(400).json({ message: 'Record the return first.' });

    const method = ['Cash', 'GCash', 'Maya'].includes(req.body.method) ? req.body.method : 'Cash';
    if (c.refundable > 0) await L.addPayment(b.booking_id, 'Deposit Refund', c.refundable, method, req.user.full_name);
    else if (c.balance_due > 0) await L.addPayment(b.booking_id, 'Balance Payment', c.balance_due, method, req.user.full_name);
    await db.query("UPDATE bookings SET status='Completed', rental_status='Completed' WHERE booking_id=?", [b.booking_id]);
    res.json(await reload(b.booking_id));
  } catch (e) { fail(res, e); }
});

module.exports = router;
