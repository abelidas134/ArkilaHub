// /api/v1/bookings  (FR-BKG-02 to FR-BKG-08, FR-PAY-01, FR-PAY-05 to FR-PAY-08)
const express = require('express');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

const MAX_DAYS = 90;   // longest single booking

async function reload(id) {
  return B.mapBooking(await B.getRow(id));
}

// GET /bookings  - customers: their own; staff/admin: all (FR-BKG-05, FR-BKG-08)
router.get('/', U.wrap(async (req, res) => {
  const f = req.query;
  let sql = B.BOOKING_SELECT + ' JOIN Users u ON u.user_id = b.Users_user_id WHERE 1=1';
  const args = [];
  if (!U.isStaff(req.user)) { sql += ' AND b.Users_user_id=?'; args.push(req.user.user_id); }
  else if (f.userId) { sql += ' AND b.Users_user_id=?'; args.push(Number(f.userId)); }
  if (f.status) { sql += ' AND b.status=?'; args.push(f.status); }
  if (f.search) {
    sql += ' AND CONCAT(b.ref," ",u.first_name," ",u.last_name) LIKE ?';
    args.push('%' + f.search + '%');
  }
  const [rows] = await db.query(sql + ' ORDER BY b.created_at DESC, b.booking_id DESC', args);
  res.json(await Promise.all(rows.map(B.mapBooking)));
}));

// GET /bookings/:id
router.get('/:id', U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (row) res.json(await B.mapBooking(row));
}));

// GET /bookings/:id/agreement  - the rental agreement (FR-PAY-01)
router.get('/:id/agreement', U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  if (!row.agreement_id) return res.status(404).json({ message: 'This booking has no rental agreement (it was declined).' });
  res.json(await B.mapBooking(row));
}));

// POST /bookings  - approved right away, or declined with a reason (FR-BKG-02 to 04)
router.post('/', roleRequired('customer'), U.wrap(async (req, res) => {
  const d = req.body || {};
  const pickup = new Date(d.pickup_date);
  const ret = new Date(d.return_date);
  const passengers = parseInt(d.passengers, 10) || 1;

  if (isNaN(pickup) || isNaN(ret)) return res.status(400).json({ message: 'The pick-up and return dates are required.' });
  if (pickup.getTime() < Date.now() - 60 * 1000) return res.status(400).json({ message: 'The pick-up date and time cannot be in the past.' });
  if (ret <= pickup) return res.status(400).json({ message: 'The return date and time must be after the pick-up.' });
  if (ret - pickup > MAX_DAYS * U.DAY) return res.status(400).json({ message: 'A booking can be at most ' + MAX_DAYS + ' days.' });
  for (const k of ['pickup_location', 'dropoff_location', 'full_name', 'phone', 'license_no', 'license_expiry']) {
    if (!U.clean(d[k])) return res.status(400).json({ message: 'Please fill in all required fields.' });
  }
  if (isNaN(new Date(d.license_expiry)) || new Date(d.license_expiry + 'T23:59:59') < ret) {
    return res.status(400).json({ message: "Your driver's license must be valid until the return date." });
  }

  const id = await db.transaction(async (conn) => {
    // lock the car's row so two bookings for it can't be checked at the same moment (NFR-09)
    const [[v]] = await conn.query('SELECT * FROM Vehicles WHERE vehicle_id=? AND is_removed=0 FOR UPDATE', [d.vehicle_id]);
    if (!v) throw Object.assign(new Error('Vehicle not found.'), { status: 404 });
    if (passengers < 1 || passengers > v.seats) throw Object.assign(new Error('This vehicle only seats ' + v.seats + ' people.'), { status: 400 });

    // the fee is always worked out here, never taken from the screen (FR-PAY-02)
    const days = B.rentalDays(pickup, ret);
    const total = U.money(Number(v.daily_rate) * days);
    const problem = await B.conflict(conn, v.vehicle_id, pickup, ret);

    const [r] = await conn.query(
      `INSERT INTO Bookings (Users_user_id, Vehicles_vehicle_id, pickup_date, dropoff_date, status, total_fee,
         pickup_location, dropoff_location, passengers, notes, driver_full_name, driver_phone, driver_address,
         driver_license_no, driver_license_expiry, daily_rate, days, deposit, approved_at, decline_reason)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [req.user.user_id, v.vehicle_id, pickup, ret, problem ? 'Declined' : 'Approved', total,
        U.clean(d.pickup_location, 160), U.clean(d.dropoff_location, 160), passengers, U.clean(d.notes, 1000),
        U.clean(d.full_name, 160), U.clean(d.phone, 30), U.clean(d.address, 255), U.clean(d.license_no, 40),
        U.clean(d.license_expiry, 10), v.daily_rate, days, v.security_deposit, problem ? null : new Date(), problem]);
    await conn.query('UPDATE Bookings SET ref=? WHERE booking_id=?', [U.refNo('BK', r.insertId), r.insertId]);

    // FR-PAY-01: every approved booking gets a rental agreement
    if (!problem) {
      const [a] = await conn.query(
        "INSERT INTO Agreement (Bookings_booking_id, total_fee, security_deposit, status) VALUES (?,?,?,'Reserved')",
        [r.insertId, total, v.security_deposit]);
      await conn.query('UPDATE Agreement SET agreement_no=? WHERE agreement_id=?', [U.refNo('RA', a.insertId), a.insertId]);
    }
    return r.insertId;
  });

  res.status(201).json(await reload(id));
}));

// PATCH /bookings/:id/cancel  { reason }  (FR-BKG-06, FR-BKG-08)
router.patch('/:id/cancel', U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  const byStaff = U.isStaff(req.user);
  const reason = U.clean(req.body.reason, 255);
  if (row.status !== 'Approved') return res.status(400).json({ message: 'Only approved bookings that have not started can be cancelled.' });
  if (!byStaff && new Date(row.pickup_date).getTime() <= Date.now()) {
    return res.status(400).json({ message: 'Bookings can only be cancelled before the pick-up date.' });
  }
  if (byStaff && !reason) return res.status(400).json({ message: 'Please give a reason for cancelling.' });

  await db.query("UPDATE Bookings SET status='Cancelled', cancel_reason=? WHERE booking_id=?",
    [reason || 'Cancelled by customer', row.booking_id]);
  await db.query("UPDATE Agreement SET status='Cancelled' WHERE Bookings_booking_id=?", [row.booking_id]);
  await B.refreshVehicleStatus(row.Vehicles_vehicle_id);
  res.json(await reload(row.booking_id));
}));

// POST /bookings/:id/extensions  { return_date }  -> { extension, booking }  (FR-BKG-07)
router.post('/:id/extensions', roleRequired('customer'), U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  if (!['Approved', 'Ongoing'].includes(row.status) || row.returned_at) {
    return res.status(400).json({ message: 'Only approved or ongoing rentals can be extended.' });
  }
  const newDate = new Date(req.body.return_date);
  if (isNaN(newDate) || newDate <= new Date(row.dropoff_date)) {
    return res.status(400).json({ message: 'The new return date must be after the current return date.' });
  }
  if (newDate - new Date(row.pickup_date) > MAX_DAYS * U.DAY) {
    return res.status(400).json({ message: 'A booking can be at most ' + MAX_DAYS + ' days.' });
  }

  const ext = await db.transaction(async (conn) => {
    await conn.query('SELECT vehicle_id FROM Vehicles WHERE vehicle_id=? FOR UPDATE', [row.Vehicles_vehicle_id]);
    const problem = await B.conflict(conn, row.Vehicles_vehicle_id, row.dropoff_date, newDate, row.booking_id);
    const e = { requested_at: new Date().toISOString(), old_return: U.toIso(row.dropoff_date), new_return: newDate.toISOString() };
    const log = U.parseJson(row.extension_log, []);

    if (problem) {
      e.status = 'Declined';
      e.reason = problem;
      log.push(e);
      await conn.query('UPDATE Bookings SET extension_log=? WHERE booking_id=?', [JSON.stringify(log), row.booking_id]);
      return e;
    }

    const days = B.rentalDays(row.pickup_date, newDate);
    const total = U.money(days * Number(row.daily_rate));
    e.status = 'Approved';
    e.extra_fee = U.money(total - Number(row.total_fee));
    log.push(e);
    const paidAll = Number(row.paid_amount) >= total + Number(row.deposit);
    await conn.query(
      'UPDATE Bookings SET days=?, total_fee=?, dropoff_date=?, extension_log=?, payment_status=? WHERE booking_id=?',
      [days, total, newDate, JSON.stringify(log), paidAll ? 'Paid' : 'Unpaid', row.booking_id]);
    await conn.query(
      "UPDATE Agreement SET total_fee=?, status=IF(status='Overdue' AND ? > NOW(), 'Ongoing', status) WHERE Bookings_booking_id=?",
      [total, newDate, row.booking_id]);
    return e;
  });

  res.json({ extension: ext, booking: await reload(row.booking_id) });
}));

// POST /bookings/:id/pickup  { at, fuel, mileage, condition }  (FR-PAY-05)
router.post('/:id/pickup', roleRequired('staff'), U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  const d = req.body || {};
  const at = d.at ? new Date(d.at) : new Date();
  const fuel = parseInt(d.fuel, 10);
  const mileage = parseInt(d.mileage, 10);

  if (row.status !== 'Approved') return res.status(400).json({ message: 'Pick-up can only be recorded for an approved booking.' });
  if ((await B.sumPaid(row.agreement_id, ['Security Deposit'])) < Number(row.deposit)) {
    return res.status(400).json({ message: 'The security deposit is not paid yet. Record the payment first.' });
  }
  if (isNaN(at)) return res.status(400).json({ message: 'Enter the pick-up date and time.' });
  if (!(fuel >= 0 && fuel <= 8)) return res.status(400).json({ message: 'Choose the fuel level.' });
  if (!(mileage >= 0)) return res.status(400).json({ message: 'Enter the odometer reading.' });
  if (!U.clean(d.condition)) return res.status(400).json({ message: "Describe the car's condition." });

  await db.transaction(async (conn) => {
    await conn.query(
      "UPDATE Agreement SET pickup=?, fuel_out=?, mileage_out=?, condition_notes=?, pickup_staff=?, status='Ongoing' WHERE agreement_id=?",
      [at, fuel, mileage, U.clean(d.condition, 255), req.user.full_name, row.agreement_id]);
    await conn.query("UPDATE Bookings SET status='Ongoing' WHERE booking_id=?", [row.booking_id]);
    await conn.query("UPDATE Vehicles SET status='Rented' WHERE vehicle_id=?", [row.Vehicles_vehicle_id]);   // FR-FLT-03
  });
  res.json(await reload(row.booking_id));
}));

// POST /bookings/:id/return  { at, fuel, mileage, condition, damages, damage_cost, needs_maintenance }
// Step 1 of 2: saves the return, works out the charges and makes the invoice (FR-PAY-06, 07, 09)
router.post('/:id/return', roleRequired('staff'), U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  const d = req.body || {};
  const rec = {
    at: d.at ? new Date(d.at) : new Date(),
    fuel: parseInt(d.fuel, 10),
    mileage: parseInt(d.mileage, 10),
    damage_cost: U.money(d.damage_cost)
  };

  if (row.status !== 'Ongoing' || row.returned_at) return res.status(400).json({ message: 'Only ongoing rentals can be returned.' });
  if (isNaN(rec.at)) return res.status(400).json({ message: 'Enter the return date and time.' });
  if (!(rec.fuel >= 0 && rec.fuel <= 8)) return res.status(400).json({ message: 'Choose the fuel level.' });
  if (!(rec.mileage >= Number(row.mileage_out || 0))) {
    return res.status(400).json({ message: 'The odometer must be at least ' + Number(row.mileage_out || 0).toLocaleString() + ' km.' });
  }
  if (!U.clean(d.condition)) return res.status(400).json({ message: "Describe the car's condition." });
  if (rec.damage_cost < 0) return res.status(400).json({ message: 'The damage cost cannot be negative.' });
  if (rec.damage_cost > 0 && !U.clean(d.damages)) return res.status(400).json({ message: 'Describe the damage you are charging for.' });

  const [[v]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=?', [row.Vehicles_vehicle_id]);
  const feePaid = await B.sumPaid(row.agreement_id, ['Rental Fee', 'Extension Fee']);
  const unpaidFee = Math.max(0, U.money(Number(row.total_fee) - feePaid));
  const c = B.computeReturnCharges(row, v, rec, unpaidFee);

  await db.transaction(async (conn) => {
    await conn.query(
      `UPDATE Agreement SET dropoff=?, fuel_in=?, mileage_in=?, condition_notes_in=?, damages=?,
         late_hours=?, late_fee=?, missing_fuel=?, fuel_charge=?, damage_charge=?, unpaid_fee=?, refund_amount=?, balance_due=?,
         needs_maintenance=?, return_staff=?, status='Returned', invoice_no=? WHERE agreement_id=?`,
      [rec.at, rec.fuel, rec.mileage, U.clean(d.condition, 255), U.clean(d.damages, 255),
        c.late_hours, c.late_fee, c.missing_fuel, c.fuel_charge, c.damage_charge, c.unpaid_fee, c.refundable, c.balance_due,
        d.needs_maintenance ? 1 : 0, req.user.full_name, U.refNo('INV', row.agreement_id), row.agreement_id]);

    if (d.needs_maintenance) {
      await conn.query("UPDATE Vehicles SET status='Under Maintenance' WHERE vehicle_id=?", [v.vehicle_id]);
      await conn.query(
        'INSERT INTO Maintenance (Vehicles_vehicle_id, service_date, description, cost, done, recorded_by) VALUES (?,?,?,?,0,?)',
        [v.vehicle_id, rec.at, 'Check after return of ' + row.ref + (d.damages ? ': ' + U.clean(d.damages, 180) : ''), 0, req.user.full_name]);
    } else {
      await conn.query("UPDATE Vehicles SET status='Available' WHERE vehicle_id=? AND status='Rented'", [v.vehicle_id]);
      await B.refreshVehicleStatus(v.vehicle_id, conn);
    }
  });
  res.json(await reload(row.booking_id));
}));

// POST /bookings/:id/settle  { method }
// Step 2 of 2: records the deposit refund or the balance payment, then closes the rental (FR-PAY-07)
router.post('/:id/settle', roleRequired('staff'), U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  if (row.status !== 'Ongoing' || !row.returned_at) return res.status(400).json({ message: 'Record the return first.' });

  const method = ['Cash', 'GCash', 'Maya'].includes(req.body.method) ? req.body.method : 'Cash';
  await db.transaction(async (conn) => {
    if (Number(row.refund_amount) > 0) {
      await B.addPayment(conn, row.agreement_id, 'Deposit Refund', row.refund_amount, method, req.user.full_name);
    } else if (Number(row.balance_due) > 0) {
      await B.addPayment(conn, row.agreement_id, 'Balance Payment', row.balance_due, method, req.user.full_name);
    }
    // everything owed is now settled from the deposit or the balance payment
    await conn.query("UPDATE Bookings SET status='Completed', payment_status='Paid' WHERE booking_id=?", [row.booking_id]);
    await conn.query("UPDATE Agreement SET status='Completed' WHERE agreement_id=?", [row.agreement_id]);
  });
  res.json(await reload(row.booking_id));
}));

module.exports = router;
