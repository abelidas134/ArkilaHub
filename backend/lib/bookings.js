const db = require('../db');
const { mapVehicle } = require('../routes/vehicles');
const { publicUser } = require('../routes/users');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FUEL_CHARGE_PER_EIGHTH = 400; // same value as js/api.js

function toIso(x) { return x ? new Date(x).toISOString() : null; }
function parseJson(x) { return x ? (typeof x === 'string' ? JSON.parse(x) : x) : null; }
function money(n) { return Math.round(Number(n || 0) * 100) / 100; }
function isStaff(user) { return !!user && ['staff', 'admin'].includes(user.role); }
function ymd(d) {
  if (!d) return null;
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
// BK-2026-00005, OR-2026-00012 ... (same look as the demo data)
function no(prefix, id) {
  return prefix + '-' + new Date().getFullYear() + '-' + String(id).padStart(5, '0');
}

// Load a booking and check this user may use it (customers: own bookings only)
async function loadBooking(req, res) {
  const [[b]] = await db.query('SELECT * FROM bookings WHERE booking_id=?', [req.params.id]);
  if (!b) {
    res.status(404).json({ message: 'Booking not found.' });
    return null;
  }
  if (!isStaff(req.user) && b.user_id !== req.user.user_id) {
    res.status(404).json({ message: 'Booking not found.' });
    return null;
  }
  return b;
}

function mapPayment(p) {
  return {
    payment_id: p.payment_id,
    booking_id: p.booking_id,
    receipt_no: p.receipt_no,
    type: p.type,
    amount: Number(p.amount),
    method: p.method,
    status: p.status,
    paid_on: toIso(p.paid_on),
    recorded_by: p.recorded_by
  };
}

// Booking + vehicle + customer + payments (same shape as withDetails() in js/api.js)
async function mapBooking(b) {
  const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [b.vehicle_id]);
  const [[u]] = await db.query('SELECT * FROM users WHERE user_id=?', [b.user_id]);
  const [pays] = await db.query('SELECT * FROM payments WHERE booking_id=? ORDER BY paid_on, payment_id', [b.booking_id]);
  const total = Number(b.total_fee);
  const deposit = Number(b.deposit);
  const paid = Number(b.paid_amount);
  return {
    booking_id: b.booking_id,
    ref: b.ref,
    user_id: b.user_id,
    vehicle_id: b.vehicle_id,
    pickup_location: b.pickup_location,
    dropoff_location: b.dropoff_location,
    pickup_date: toIso(b.pickup_date),
    return_date: toIso(b.return_date),
    passengers: b.passengers,
    notes: b.notes,
    driver: {
      full_name: b.driver_full_name,
      phone: b.driver_phone,
      address: b.driver_address,
      license_no: b.driver_license_no,
      license_expiry: ymd(b.driver_license_expiry)
    },
    status: b.status,
    rental_status: b.rental_status,
    payment_status: b.payment_status,
    daily_rate: Number(b.daily_rate),
    days: b.days,
    total_fee: total,
    deposit,
    paid_amount: paid,
    amount_due: Math.max(0, money(total + deposit - paid)),
    pay_deadline: b.status === 'Approved' && paid === 0 && b.approved_at ? toIso(new Date(b.approved_at).getTime() + DAY) : null,
    created_at: toIso(b.created_at),
    approved_at: toIso(b.approved_at),
    decline_reason: b.decline_reason,
    cancel_reason: b.cancel_reason,
    agreement_no: b.agreement_no,
    invoice_no: b.invoice_no,
    pickup_record: parseJson(b.pickup_record),
    return_record: parseJson(b.return_record),
    charges: parseJson(b.charges),
    extensions: parseJson(b.extensions) || [],
    payments: pays.map(mapPayment),
    vehicle: v ? mapVehicle(v) : null,
    customer: u ? publicUser(u) : null
  };
}

async function sumPaid(bookingId, types) {
  const [[{ s }]] = await db.query(
    `SELECT COALESCE(SUM(amount),0) s FROM payments WHERE booking_id=? AND status='Paid' AND type IN (${types.map(() => '?').join(',')})`,
    [bookingId, ...types]
  );
  return money(s);
}

// Save one payment row. Paid rows get a receipt number like OR-2026-00007.
async function addPayment(bookingId, type, amount, method, recordedBy, status) {
  status = status || 'Paid';
  const [r] = await db.query(
    'INSERT INTO payments (booking_id,receipt_no,type,amount,method,status,recorded_by) VALUES (?,?,?,?,?,?,?)',
    [bookingId, null, type, money(amount), method, status, recordedBy]
  );
  if (status === 'Paid') {
    await db.query('UPDATE payments SET receipt_no=? WHERE payment_id=?', [no('OR', r.insertId), r.insertId]);
  }
  const [[p]] = await db.query('SELECT * FROM payments WHERE payment_id=?', [r.insertId]);
  return mapPayment(p);
}

// What is still unpaid, split like the cash screen does
async function balances(b) {
  const feeLeft = Math.max(0, money(Number(b.total_fee) - (await sumPaid(b.booking_id, ['Rental Fee', 'Extension Fee']))));
  const depLeft = Math.max(0, money(Number(b.deposit) - (await sumPaid(b.booking_id, ['Security Deposit']))));
  const feeType = (await sumPaid(b.booking_id, ['Rental Fee'])) > 0 ? 'Extension Fee' : 'Rental Fee';
  return { feeLeft, depLeft, feeType };
}

// Split an online payment: rental / extension fee first, then the deposit
async function allocate(b, amount) {
  const { feeLeft, depLeft, feeType } = await balances(b);
  const toFee = money(Math.min(amount, feeLeft));
  const toDep = money(Math.min(amount - toFee, depLeft));
  const rows = [];
  if (toFee > 0) rows.push([feeType, toFee]);
  if (toDep > 0) rows.push(['Security Deposit', toDep]);
  return rows;
}

// After any payment: update paid_amount / payment_status, and reserve the car once fully paid
async function afterPayment(bookingId) {
  const paid = await sumPaid(bookingId, ['Rental Fee', 'Extension Fee', 'Security Deposit']);
  await db.query(
    "UPDATE bookings SET paid_amount=?, payment_status=IF(? >= total_fee + deposit,'Paid','Unpaid') WHERE booking_id=?",
    [paid, paid, bookingId]
  );
  const [[b]] = await db.query('SELECT * FROM bookings WHERE booking_id=?', [bookingId]);
  if (b.payment_status === 'Paid' && b.status === 'Approved') {
    await db.query("UPDATE vehicles SET status='Reserved' WHERE vehicle_id=? AND status='Available'", [b.vehicle_id]);
  }
  return b;
}

// Late, fuel and damage charges (FR-PAY-07). Same rules as computeReturnCharges() in js/api.js:
// 15 minute grace, late_fee per hour, 1/8 tank = FUEL_CHARGE_PER_EIGHTH
function computeReturnCharges(b, v, rec) {
  const lateMs = new Date(rec.at) - new Date(b.return_date);
  const lateHours = lateMs > 15 * 60 * 1000 ? Math.ceil(lateMs / HOUR) : 0;
  const pickup = parseJson(b.pickup_record);
  const pickupFuel = pickup ? Number(pickup.fuel) : 8;
  const missingFuel = Math.max(0, pickupFuel - Number(rec.fuel || 0));
  const late = money(lateHours * Number(v.late_fee));
  const fuel = money(missingFuel * FUEL_CHARGE_PER_EIGHTH);
  const damage = money(rec.damage_cost);
  const total = money(late + fuel + damage);
  const left = money(Number(b.deposit) - total);
  return {
    late_hours: lateHours,
    late_fee: late,
    missing_fuel: missingFuel,
    fuel_charge: fuel,
    damage_charge: damage,
    total_charges: total,
    refundable: left > 0 ? left : 0,
    balance_due: left < 0 ? -left : 0
  };
}

module.exports = {
  DAY, toIso, parseJson, money, isStaff, ymd, no, loadBooking,
  mapPayment, mapBooking, sumPaid, addPayment, balances, allocate, afterPayment, computeReturnCharges
};
