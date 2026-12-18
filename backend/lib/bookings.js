// =========================================================
// Booking, agreement and payment logic shared by the routes
// (Bookings + Agreement + Payments tables from the ERD)
// =========================================================
const db = require('../db');
const U = require('./util');

const FUEL_CHARGE_PER_EIGHTH = 400;   // ₱ for each 1/8 tank missing on return
const GRACE_MINUTES = 15;             // late fee starts after 15 minutes

// One booking with its agreement columns, as one row.
// Agreement columns that clash with Bookings get their own names.
const BOOKING_SELECT = `
  SELECT b.*,
         a.agreement_id, a.agreement_no, a.invoice_no, a.status AS rental_status,
         a.fuel_out, a.mileage_out, a.fuel_in, a.mileage_in,
         a.condition_notes, a.condition_notes_in, a.damages,
         a.pickup AS picked_up_at, a.dropoff AS returned_at,
         a.late_hours, a.late_fee AS late_charge, a.missing_fuel, a.fuel_charge, a.damage_charge,
         a.refund_amount, a.unpaid_fee, a.balance_due, a.needs_maintenance, a.pickup_staff, a.return_staff
  FROM Bookings b
  LEFT JOIN Agreement a ON a.Bookings_booking_id = b.booking_id`;

async function getRow(id, conn) {
  const [[row]] = await (conn || db).query(BOOKING_SELECT + ' WHERE b.booking_id=?', [id]);
  return row || null;
}

// Load a booking for this request; customers may only open their own.
async function loadBooking(req, res) {
  const row = await getRow(req.params.id);
  if (!row || (!U.isStaff(req.user) && row.Users_user_id !== req.user.user_id)) {
    res.status(404).json({ message: 'Booking not found.' });
    return null;
  }
  return row;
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
    paid_on: U.toIso(p.paid_on),
    recorded_by: p.recorded_by
  };
}

async function paymentsOf(agreementId) {
  if (!agreementId) return [];
  const [rows] = await db.query(
    `SELECT p.*, a.Bookings_booking_id AS booking_id FROM Payments p
     JOIN Agreement a ON a.agreement_id = p.Agreement_agreement_id
     WHERE p.Agreement_agreement_id=? ORDER BY p.paid_on, p.payment_id`, [agreementId]);
  return rows.map(mapPayment);
}

function chargesOf(row) {
  if (!row.returned_at) return null;
  const total = U.money(Number(row.late_charge) + Number(row.fuel_charge) + Number(row.damage_charge));
  return {
    late_hours: row.late_hours,
    late_fee: Number(row.late_charge),
    missing_fuel: row.missing_fuel,
    fuel_charge: Number(row.fuel_charge),
    damage_charge: Number(row.damage_charge),
    total_charges: total,
    unpaid_fee: Number(row.unpaid_fee || 0),
    refundable: Number(row.refund_amount),
    balance_due: Number(row.balance_due)
  };
}

// Booking + vehicle + customer + payments, the same shape the front end uses
async function mapBooking(row) {
  const [[v]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=?', [row.Vehicles_vehicle_id]);
  const [[u]] = await db.query('SELECT * FROM Users WHERE user_id=?', [row.Users_user_id]);
  const total = Number(row.total_fee);
  const deposit = Number(row.deposit);
  const paid = Number(row.paid_amount);
  const approvedUnpaid = row.status === 'Approved' && paid === 0 && row.approved_at;

  return {
    booking_id: row.booking_id,
    ref: row.ref,
    user_id: row.Users_user_id,
    vehicle_id: row.Vehicles_vehicle_id,
    pickup_location: row.pickup_location,
    dropoff_location: row.dropoff_location,
    pickup_date: U.toIso(row.pickup_date),
    return_date: U.toIso(row.dropoff_date),
    passengers: row.passengers,
    notes: row.notes || '',
    driver: {
      full_name: row.driver_full_name,
      phone: row.driver_phone,
      address: row.driver_address,
      license_no: row.driver_license_no,
      license_expiry: U.ymd(row.driver_license_expiry)
    },
    status: row.status,
    rental_status: row.rental_status && row.rental_status !== 'Cancelled' ? row.rental_status : null,
    payment_status: row.payment_status,
    daily_rate: Number(row.daily_rate),
    days: row.days,
    total_fee: total,
    deposit,
    paid_amount: paid,
    amount_due: Math.max(0, U.money(total + deposit - paid)),
    pay_deadline: approvedUnpaid ? U.toIso(new Date(row.approved_at).getTime() + U.DAY) : null,
    created_at: U.toIso(row.created_at),
    approved_at: U.toIso(row.approved_at),
    decline_reason: row.decline_reason,
    cancel_reason: row.cancel_reason,
    agreement_no: row.agreement_no || null,
    invoice_no: row.invoice_no || null,
    pickup_record: row.picked_up_at ? {
      at: U.toIso(row.picked_up_at), fuel: row.fuel_out, mileage: row.mileage_out,
      condition: row.condition_notes, staff: row.pickup_staff
    } : null,
    return_record: row.returned_at ? {
      at: U.toIso(row.returned_at), fuel: row.fuel_in, mileage: row.mileage_in,
      condition: row.condition_notes_in, damages: row.damages || '',
      damage_cost: Number(row.damage_charge), needs_maintenance: !!row.needs_maintenance, staff: row.return_staff
    } : null,
    charges: chargesOf(row),
    extensions: U.parseJson(row.extension_log, []),
    payments: await paymentsOf(row.agreement_id),
    vehicle: v ? U.mapVehicle(v) : null,
    customer: u ? U.publicUser(u) : null
  };
}

// Why this vehicle can't be booked from `from` to `to` (or null if it can). FR-BKG-03
// Checks: vehicle state, open maintenance, and overlapping Approved/Ongoing bookings.
async function conflict(conn, vehicleId, from, to, ignoreBookingId) {
  const [[v]] = await conn.query('SELECT * FROM Vehicles WHERE vehicle_id=?', [vehicleId]);
  if (!v || v.is_removed) return 'Vehicle not found.';
  if (v.status === 'Under Maintenance') return 'The vehicle is under maintenance on the selected dates.';
  if (v.status === 'Unavailable') return 'The vehicle is not available for booking right now.';

  const [[open]] = await conn.query('SELECT COUNT(*) n FROM Maintenance WHERE Vehicles_vehicle_id=? AND done=0', [vehicleId]);
  if (open.n > 0) return 'The vehicle is under maintenance on the selected dates.';

  const [rows] = await conn.query(
    `SELECT b.ref, b.pickup_date, b.dropoff_date, b.status, a.dropoff AS returned_at
     FROM Bookings b LEFT JOIN Agreement a ON a.Bookings_booking_id = b.booking_id
     WHERE b.Vehicles_vehicle_id=? AND b.booking_id<>? AND b.status IN ('Approved','Ongoing')`,
    [vehicleId, ignoreBookingId || 0]);

  const a = new Date(from).getTime();
  const z = new Date(to).getTime();
  for (const b of rows) {
    let end = new Date(b.dropoff_date).getTime();
    // a car that is still out (late) stays blocked until it is actually returned
    if (b.status === 'Ongoing' && !b.returned_at) end = Math.max(end, Date.now());
    if (new Date(b.pickup_date).getTime() < z && a < end) {
      return 'The vehicle is already booked from ' + fmt(b.pickup_date) + ' to ' + fmt(b.dropoff_date) + '.';
    }
  }
  return null;
}

function fmt(d) {
  return new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function rentalDays(from, to) {
  return Math.max(1, Math.ceil((new Date(to) - new Date(from)) / U.DAY));
}

// Late, fuel and damage charges on return (FR-PAY-07).
// unpaidFee = rental fee not paid yet; it is also taken from the deposit.
function computeReturnCharges(row, vehicle, rec, unpaidFee) {
  const lateMs = new Date(rec.at) - new Date(row.dropoff_date);
  const lateHours = lateMs > GRACE_MINUTES * 60 * 1000 ? Math.ceil(lateMs / U.HOUR) : 0;
  const fuelOut = row.fuel_out != null ? Number(row.fuel_out) : 8;
  const missingFuel = Math.max(0, fuelOut - Number(rec.fuel || 0));
  const late = U.money(lateHours * Number(vehicle.late_fee));
  const fuel = U.money(missingFuel * FUEL_CHARGE_PER_EIGHTH);
  const damage = U.money(rec.damage_cost);
  const total = U.money(late + fuel + damage);
  const unpaid = U.money(unpaidFee || 0);
  const left = U.money(Number(row.deposit) - total - unpaid);
  return {
    late_hours: lateHours,
    late_fee: late,
    missing_fuel: missingFuel,
    fuel_charge: fuel,
    damage_charge: damage,
    total_charges: total,
    unpaid_fee: unpaid,
    refundable: left > 0 ? left : 0,
    balance_due: left < 0 ? -left : 0
  };
}

async function sumPaid(agreementId, types, conn) {
  const [[{ s }]] = await (conn || db).query(
    `SELECT COALESCE(SUM(amount),0) s FROM Payments
     WHERE Agreement_agreement_id=? AND status='Paid' AND type IN (${types.map(() => '?').join(',')})`,
    [agreementId, ...types]);
  return U.money(s);
}

// Save a payment. Paid ones get a receipt number OR-YYYY-00001 (FR-PAY-09).
async function addPayment(conn, agreementId, type, amount, method, recordedBy, status, paymongoId) {
  status = status || 'Paid';
  const [r] = await conn.query(
    `INSERT INTO Payments (Agreement_agreement_id, type, amount, method, status, recorded_by, paymongo_payment_id)
     VALUES (?,?,?,?,?,?,?)`,
    [agreementId, type, U.money(amount), method, status, recordedBy || null, paymongoId || null]);
  if (status === 'Paid') {
    await conn.query('UPDATE Payments SET receipt_no=? WHERE payment_id=?', [U.refNo('OR', r.insertId), r.insertId]);
  }
  const [[p]] = await conn.query(
    `SELECT p.*, a.Bookings_booking_id AS booking_id FROM Payments p
     JOIN Agreement a ON a.agreement_id = p.Agreement_agreement_id WHERE p.payment_id=?`, [r.insertId]);
  return mapPayment(p);
}

// What is still unpaid, split into rental fee and deposit
async function balances(row, conn) {
  const feePaid = await sumPaid(row.agreement_id, ['Rental Fee', 'Extension Fee'], conn);
  const depPaid = await sumPaid(row.agreement_id, ['Security Deposit'], conn);
  const rentalPaid = await sumPaid(row.agreement_id, ['Rental Fee'], conn);
  return {
    feeLeft: Math.max(0, U.money(Number(row.total_fee) - feePaid)),
    depLeft: Math.max(0, U.money(Number(row.deposit) - depPaid)),
    feeType: rentalPaid > 0 ? 'Extension Fee' : 'Rental Fee'
  };
}

// Split an online payment: rental / extension fee first, then the deposit
async function allocate(row, amount, conn) {
  const { feeLeft, depLeft, feeType } = await balances(row, conn);
  const toFee = U.money(Math.min(amount, feeLeft));
  const toDep = U.money(Math.min(amount - toFee, depLeft));
  const parts = [];
  if (toFee > 0) parts.push([feeType, toFee]);
  if (toDep > 0) parts.push(['Security Deposit', toDep]);
  return parts;
}

// After any payment: update paid_amount / payment_status and the car's status
async function afterPayment(bookingId, conn) {
  conn = conn || db;
  const row = await getRow(bookingId, conn);
  const paid = await sumPaid(row.agreement_id, ['Rental Fee', 'Extension Fee', 'Security Deposit'], conn);
  const status = paid >= U.money(Number(row.total_fee) + Number(row.deposit)) ? 'Paid' : 'Unpaid';
  await conn.query('UPDATE Bookings SET paid_amount=?, payment_status=? WHERE booking_id=?', [paid, status, bookingId]);
  await refreshVehicleStatus(row.Vehicles_vehicle_id, conn);
}

// FR-FLT-03: work out Available / Reserved / Rented from the bookings.
// Under Maintenance and Unavailable are set by people, so they are left alone.
async function refreshVehicleStatus(vehicleId, conn) {
  conn = conn || db;
  const [[v]] = await conn.query('SELECT status FROM Vehicles WHERE vehicle_id=?', [vehicleId]);
  if (!v || v.status === 'Under Maintenance' || v.status === 'Unavailable') return;
  const [[out]] = await conn.query(
    `SELECT COUNT(*) n FROM Bookings b JOIN Agreement a ON a.Bookings_booking_id=b.booking_id
     WHERE b.Vehicles_vehicle_id=? AND b.status='Ongoing' AND a.dropoff IS NULL`, [vehicleId]);
  const [[reserved]] = await conn.query(
    "SELECT COUNT(*) n FROM Bookings WHERE Vehicles_vehicle_id=? AND status='Approved' AND payment_status='Paid'", [vehicleId]);
  const next = out.n > 0 ? 'Rented' : (reserved.n > 0 ? 'Reserved' : 'Available');
  if (next !== v.status) await conn.query('UPDATE Vehicles SET status=? WHERE vehicle_id=?', [next, vehicleId]);
}

module.exports = {
  FUEL_CHARGE_PER_EIGHTH, BOOKING_SELECT, getRow, loadBooking, mapBooking, mapPayment,
  conflict, rentalDays, computeReturnCharges, sumPaid, addPayment, balances, allocate,
  afterPayment, refreshVehicleStatus
};
