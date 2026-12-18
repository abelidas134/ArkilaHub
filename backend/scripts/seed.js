// =========================================================
// Demo data:  npm run seed
// Adds staff, customers, bookings, payments, maintenance and incidents
// (dates are worked out from today, so the demo always looks current).
// Run it after importing database/arkilahub.sql. It clears earlier demo data.
// All demo passwords: password123 (stored as bcrypt hashes).
// =========================================================
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { runJobs } = require('../jobs');

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const today = new Date(); today.setHours(0, 0, 0, 0);
const at = (dayOffset, hour) => { const d = new Date(today.getTime() + dayOffset * DAY); d.setHours(hour || 9, 0, 0, 0); return d; };

async function main() {
  const hash = await bcrypt.hash('password123', 10);

  // ---- clear earlier demo data (keeps the pre-set admins and the fleet) ----
  await db.query('SET FOREIGN_KEY_CHECKS=0');
  for (const t of ['Payments', 'Incident', 'Agreement', 'Bookings', 'Maintenance']) await db.query('TRUNCATE TABLE ' + t);
  await db.query("DELETE FROM Users WHERE role <> 'admin'");
  await db.query('SET FOREIGN_KEY_CHECKS=1');
  await db.query("UPDATE Vehicles SET status='Available' WHERE status IN ('Reserved','Rented')");

  // ---- people ----
  async function addUser(u) {
    const [r] = await db.query(
      `INSERT INTO Users (first_name, last_name, email, phone, password_hash, license_no, license_expiry, role, is_active,
         address_region, address_province, address_city, address_barangay, address_street, privacy_consent_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [u.first, u.last, u.email, u.phone, hash, u.license || null, u.expiry || null, u.role, u.active === false ? 0 : 1,
        u.addr ? u.addr[0] : null, u.addr ? u.addr[1] : null, u.addr ? u.addr[2] : null, u.addr ? u.addr[3] : null, u.addr ? u.addr[4] : null,
        u.role === 'customer' ? at(-u.since) : null, at(-u.since)]);
    return r.insertId;
  }
  const qc = ['NCR (National Capital Region)', 'Metro Manila', 'Quezon City', 'Commonwealth', '12 Mabuhay St.'];
  const cebu = ['Region VII (Central Visayas)', 'Cebu', 'City of Cebu', 'Lahug', '45 Gorordo Ave.'];
  const juan = await addUser({ first: 'Juan', last: 'Dela Cruz', email: 'juan@example.com', phone: '0917 123 4567', license: 'N01-23-456789', expiry: U.ymd(at(600)), role: 'customer', addr: qc, since: 120 });
  const maria = await addUser({ first: 'Maria', last: 'Santos', email: 'maria@example.com', phone: '0918 765 4321', license: 'N02-19-112233', expiry: U.ymd(at(400)), role: 'customer', addr: cebu, since: 95 });
  await addUser({ first: 'Paolo', last: 'Reyes', email: 'paolo@example.com', phone: '0920 555 0101', license: 'N03-20-778899', expiry: U.ymd(at(200)), role: 'customer', addr: qc, since: 60, active: false });
  const liza = await addUser({ first: 'Liza', last: 'Fernandez', email: 'liza@example.com', phone: '0927 333 8888', license: 'N04-21-445566', expiry: U.ymd(at(800)), role: 'customer', addr: cebu, since: 80 });
  await addUser({ first: 'Ana', last: 'Villanueva', email: 'staff@arkilahub.ph', phone: '0917 000 1111', role: 'staff', since: 200 });
  const carloId = await addUser({ first: 'Carlo', last: 'Mendoza', email: 'carlo.staff@arkilahub.ph', phone: '0917 000 2222', role: 'staff', since: 150 });
  const [[ana]] = await db.query("SELECT user_id FROM Users WHERE email='staff@arkilahub.ph'");

  const [vehicles] = await db.query('SELECT * FROM Vehicles');
  const car = (id) => vehicles.find((v) => v.vehicle_id === id);

  // ---- bookings ----
  // b: { user, vehicle, pickup, ret, status, paid, method, pickedUp, returned, ... }
  async function addBooking(b) {
    const v = car(b.vehicle);
    const days = B.rentalDays(b.pickup, b.ret);
    const total = U.money(days * Number(v.daily_rate));
    const created = b.created || new Date(b.pickup.getTime() - 5 * DAY);
    const approved = b.status === 'Declined' ? null : (b.approved || created);
    const [r] = await db.query(
      `INSERT INTO Bookings (Users_user_id, Vehicles_vehicle_id, pickup_date, dropoff_date, status, total_fee, pickup_location, dropoff_location,
         passengers, notes, driver_full_name, driver_phone, driver_license_no, driver_license_expiry, daily_rate, days, deposit,
         created_at, approved_at, decline_reason, cancel_reason)
       VALUES (?,?,?,?,?,?,?,?,?,?,(SELECT CONCAT(first_name,' ',last_name) FROM Users WHERE user_id=?),(SELECT phone FROM Users WHERE user_id=?),
         (SELECT license_no FROM Users WHERE user_id=?),(SELECT license_expiry FROM Users WHERE user_id=?),?,?,?,?,?,?,?)`,
      [b.user, v.vehicle_id, b.pickup, b.ret, b.status, total, b.from || 'ArkilaHub Main Office', b.to || 'ArkilaHub Main Office',
        b.passengers || 2, b.notes || '', b.user, b.user, b.user, b.user, v.daily_rate, days, v.security_deposit,
        created, approved, b.decline || null, b.cancel || null]);
    const id = r.insertId;
    await db.query('UPDATE Bookings SET ref=? WHERE booking_id=?', [U.refNo('BK', id, created), id]);
    if (b.status === 'Declined') return id;

    const rental = b.status === 'Cancelled' ? 'Cancelled' : b.returned ? 'Completed' : b.pickedUp ? 'Ongoing' : 'Reserved';
    const [a] = await db.query('INSERT INTO Agreement (Bookings_booking_id, total_fee, security_deposit, status, created_at) VALUES (?,?,?,?,?)',
      [id, total, v.security_deposit, rental, approved]);
    const agreementId = a.insertId;
    await db.query('UPDATE Agreement SET agreement_no=? WHERE agreement_id=?', [U.refNo('RA', agreementId, created), agreementId]);

    if (b.paid) {
      const when = b.paidOn || new Date(approved.getTime() + 2 * HOUR);
      for (const [type, amt] of [['Rental Fee', total], ['Security Deposit', Number(v.security_deposit)]]) {
        const [p] = await db.query(
          'INSERT INTO Payments (Agreement_agreement_id, type, amount, method, status, paid_on, recorded_by) VALUES (?,?,?,?,?,?,?)',
          [agreementId, type, amt, b.method, 'Paid', when, b.method === 'Cash' ? 'Ana Villanueva' : 'PayMongo']);
        await db.query('UPDATE Payments SET receipt_no=? WHERE payment_id=?', [U.refNo('OR', p.insertId, when), p.insertId]);
      }
      await db.query("UPDATE Bookings SET paid_amount=?, payment_status='Paid' WHERE booking_id=?", [U.money(total + Number(v.security_deposit)), id]);
    }
    if (b.pickedUp) {
      await db.query("UPDATE Agreement SET pickup=?, fuel_out=8, mileage_out=?, condition_notes='Clean, no scratches. Spare tire and tools complete.', pickup_staff='Ana Villanueva' WHERE agreement_id=?",
        [b.pickup, b.mileageOut || 25400, agreementId]);
    }
    if (b.returned) {
      const row = await B.getRow(id);
      const rec = { at: b.returnedAt || b.ret, fuel: b.fuelIn == null ? 8 : b.fuelIn, damage_cost: b.damageCost || 0 };
      const c = B.computeReturnCharges(row, v, rec);
      await db.query(
        `UPDATE Agreement SET dropoff=?, fuel_in=?, mileage_in=?, condition_notes_in=?, damages=?, late_hours=?, late_fee=?, missing_fuel=?,
           fuel_charge=?, damage_charge=?, refund_amount=?, balance_due=?, return_staff='Ana Villanueva', invoice_no=? WHERE agreement_id=?`,
        [rec.at, rec.fuel, (b.mileageOut || 25400) + (b.km || 320), b.returnNote || 'Returned in good condition.', b.damages || null,
          c.late_hours, c.late_fee, c.missing_fuel, c.fuel_charge, c.damage_charge, c.refundable, c.balance_due,
          U.refNo('INV', agreementId, rec.at), agreementId]);
      const type = c.refundable > 0 ? 'Deposit Refund' : 'Balance Payment';
      const amt = c.refundable > 0 ? c.refundable : c.balance_due;
      if (amt > 0) {
        const [p] = await db.query(
          "INSERT INTO Payments (Agreement_agreement_id, type, amount, method, status, paid_on, recorded_by) VALUES (?,?,?,'Cash','Paid',?,'Ana Villanueva')",
          [agreementId, type, amt, rec.at]);
        await db.query('UPDATE Payments SET receipt_no=? WHERE payment_id=?', [U.refNo('OR', p.insertId, rec.at), p.insertId]);
      }
    }
    return id;
  }

  // past completed rentals (fill the reports)
  const methods = ['GCash', 'Maya', 'Card', 'Cash', 'GCash', 'GCash', 'Maya', 'Card'];
  const past = [[juan, 1, -88, 3], [maria, 4, -82, 2], [liza, 7, -76, 2], [juan, 3, -70, 4], [maria, 5, -63, 3], [liza, 9, -57, 2],
    [juan, 2, -51, 1], [maria, 8, -45, 3], [liza, 4, -39, 2], [juan, 1, -33, 3], [maria, 6, -27, 2], [liza, 3, -15, 2]];
  for (let i = 0; i < past.length; i++) {
    const [user, vehicle, start, len] = past[i];
    await addBooking({ user, vehicle, pickup: at(start, 9), ret: at(start + len, 9), status: 'Completed', paid: true,
      method: methods[i % methods.length], pickedUp: true, returned: true, km: 180 + i * 35 });
  }

  // Maria - Hiace, returned 3 hours late, 2/8 tank short, with a scratch
  const hiace = await addBooking({ user: maria, vehicle: 7, pickup: at(-20, 8), ret: at(-18, 8), status: 'Completed', paid: true, method: 'Maya',
    pickedUp: true, returned: true, returnedAt: at(-18, 11), fuelIn: 6, km: 410, damages: 'Scratch on rear bumper (about 10 cm)', damageCost: 2500,
    returnNote: 'Interior clean. Scratch on rear bumper.' });
  // Juan - Honda City, cancelled by the customer
  await addBooking({ user: juan, vehicle: 4, pickup: at(-10, 10), ret: at(-8, 10), status: 'Cancelled', cancel: 'Change of travel plans', created: at(-14, 15) });
  // Maria - Innova, declined (under maintenance)
  await addBooking({ user: maria, vehicle: 6, pickup: at(3, 9), ret: at(5, 9), status: 'Declined', decline: 'The vehicle is under maintenance on the selected dates.', created: at(-1, 14) });
  // Juan - Vios, out on rent now
  await addBooking({ user: juan, vehicle: 3, pickup: at(-2, 9), ret: at(1, 9), status: 'Ongoing', paid: true, method: 'GCash', pickedUp: true, mileageOut: 31250 });
  // Liza - Fortuner, should have come back yesterday -> the job marks it Overdue
  const fortuner = await addBooking({ user: liza, vehicle: 8, pickup: at(-4, 9), ret: at(-1, 9), status: 'Ongoing', paid: true, method: 'Card', pickedUp: true, mileageOut: 18740 });
  // Juan - Xpander, approved 3 hours ago, not paid yet
  const threeHoursAgo = new Date(Date.now() - 3 * HOUR);
  await addBooking({ user: juan, vehicle: 5, pickup: at(5, 9), ret: at(8, 9), status: 'Approved', created: threeHoursAgo, approved: threeHoursAgo,
    from: 'NAIA Terminal 3', to: 'NAIA Terminal 3', passengers: 6, notes: 'Need a child car seat if available.' });
  // Maria - Wigo, approved and paid, pick-up tomorrow
  await addBooking({ user: maria, vehicle: 1, pickup: at(1, 10), ret: at(3, 10), status: 'Approved', paid: true, method: 'GCash', created: at(-1, 15), approved: at(-1, 15), paidOn: at(-1, 16) });
  // Liza - Xpander, approved and paid, later
  await addBooking({ user: liza, vehicle: 5, pickup: at(12, 9), ret: at(14, 9), status: 'Approved', paid: true, method: 'Maya', created: at(-2, 10), approved: at(-2, 10), paidOn: at(-2, 11) });

  // ---- maintenance (the Innova entry from the SQL file is replaced) ----
  const maint = [[6, -1, 'Transmission check and clutch replacement', 12500, 0], [3, -30, 'Change oil and oil filter', 2800, 1],
    [7, -17, 'Rear bumper repaint (scratch from rental)', 4200, 1], [1, -45, 'Tire rotation and wheel alignment', 1800, 1],
    [8, -60, 'Preventive maintenance service (10,000 km)', 6500, 1], [5, -25, 'Aircon cleaning', 2200, 1],
    [10, -3, 'Engine overheating - waiting for parts', 9800, 0], [2, -70, 'Battery replacement', 5400, 1]];
  for (const [vid, d, desc, cost, done] of maint) {
    await db.query('INSERT INTO Maintenance (Vehicles_vehicle_id, service_date, description, cost, done, recorded_by) VALUES (?,?,?,?,?,?)',
      [vid, at(d, 10), desc, cost, done, 'Ana Villanueva']);
  }

  // ---- incidents ----
  const agreementOf = async (bookingId) => (await B.getRow(bookingId)).agreement_id;
  await db.query('INSERT INTO Incident (Vehicles_vehicle_id, Agreement_agreement_id, incident_date, description, estimated_cost, reported_by, reported_by_id) VALUES (?,?,?,?,?,?,?)',
    [7, await agreementOf(hiace), at(-19, 15), 'Customer reported reversing into a post at a parking lot. Scratch on rear bumper.', 2500, 'Ana Villanueva', ana.user_id]);
  await db.query('INSERT INTO Incident (Vehicles_vehicle_id, Agreement_agreement_id, incident_date, description, estimated_cost, reported_by, reported_by_id) VALUES (?,?,?,?,?,?,?)',
    [8, await agreementOf(fortuner), at(-2, 13), 'Flat tire on SLEX. Customer used the spare tire. Tire needs replacement on return.', 4800, 'Carlo Mendoza', carloId]);

  // ---- vehicle statuses and the scheduled job ----
  for (const v of vehicles) await B.refreshVehicleStatus(v.vehicle_id);
  await runJobs();

  const [[n]] = await db.query('SELECT (SELECT COUNT(*) FROM Users) u, (SELECT COUNT(*) FROM Bookings) b, (SELECT COUNT(*) FROM Payments) p');
  console.log(`Demo data ready: ${n.u} users, ${n.b} bookings, ${n.p} payments. Password for every demo account: password123`);
  await db.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
