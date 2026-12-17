const db = require('./db');

// Runs every 15 minutes (NFR-08), same rules as runScheduledJobs() in js/api.js
//  1) Approved booking, nothing paid, 24 hours after approval  -> Cancelled   (FR-BKG-06)
//  2) Ongoing rental not returned yet and past its return date -> Overdue     (FR-PAY-08)
async function runJobs() {
  try {
    const [c] = await db.query(
      `UPDATE bookings SET status='Cancelled', rental_status=NULL,
         cancel_reason='Not paid within 24 hours of approval (cancelled automatically).'
       WHERE status='Approved' AND payment_status='Unpaid' AND paid_amount=0
         AND approved_at IS NOT NULL AND approved_at < (NOW() - INTERVAL 24 HOUR)`
    );
    const [o] = await db.query(
      `UPDATE bookings SET rental_status='Overdue'
       WHERE status='Ongoing' AND return_record IS NULL AND return_date < NOW()
         AND (rental_status IS NULL OR rental_status<>'Overdue')`
    );
    if (c.affectedRows || o.affectedRows) {
      console.log(`[jobs] auto-cancelled ${c.affectedRows}, marked overdue ${o.affectedRows}`);
    }
  } catch (e) {
    console.error('[jobs] failed', e);
  }
}

function startJobs() {
  runJobs();
  setInterval(runJobs, 15 * 60 * 1000);
}

module.exports = { runJobs, startJobs };
