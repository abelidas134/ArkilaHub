// Scheduled job, every 15 minutes (NFR-08)
//  1) Approved booking with nothing paid 24 hours after approval -> Cancelled  (FR-BKG-06)
//  2) Rental still out after its return time                      -> Overdue    (FR-PAY-08)
const db = require('./db');
const B = require('./lib/bookings');

async function runJobs() {
  try {
    const [unpaid] = await db.query(
      `SELECT booking_id, Vehicles_vehicle_id FROM Bookings
       WHERE status='Approved' AND paid_amount=0 AND approved_at IS NOT NULL AND approved_at < NOW() - INTERVAL 24 HOUR`);
    for (const b of unpaid) {
      await db.query("UPDATE Bookings SET status='Cancelled', cancel_reason='Not paid within 24 hours of approval (cancelled automatically).' WHERE booking_id=?", [b.booking_id]);
      await db.query("UPDATE Agreement SET status='Cancelled' WHERE Bookings_booking_id=?", [b.booking_id]);
      await B.refreshVehicleStatus(b.Vehicles_vehicle_id);
    }
    const [late] = await db.query(
      `UPDATE Agreement a JOIN Bookings b ON b.booking_id = a.Bookings_booking_id
       SET a.status='Overdue'
       WHERE b.status='Ongoing' AND a.status='Ongoing' AND a.dropoff IS NULL AND b.dropoff_date < NOW()`);
    if (unpaid.length || late.affectedRows) {
      console.log(`[jobs] cancelled ${unpaid.length} unpaid booking(s), marked ${late.affectedRows} rental(s) overdue`);
    }
  } catch (e) {
    console.error('[jobs] failed:', e.message);
  }
}

function startJobs() {
  runJobs();
  return setInterval(runJobs, 15 * 60 * 1000);
}

module.exports = { runJobs, startJobs };
