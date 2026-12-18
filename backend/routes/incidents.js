// /api/v1/incidents  (FR-RPT-04)
//   staff and admin record reports; admin views and searches all of them.
//   staff see the reports they wrote themselves.
const express = require('express');
const db = require('../db');
const U = require('../lib/util');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired, roleRequired('staff', 'admin'));

router.get('/', U.wrap(async (req, res) => {
  let sql = `SELECT i.*, v.*, b.ref AS booking_ref, b.booking_id, u.first_name, u.last_name
             FROM Incident i
             JOIN Vehicles v ON v.vehicle_id = i.Vehicles_vehicle_id
             LEFT JOIN Agreement a ON a.agreement_id = i.Agreement_agreement_id
             LEFT JOIN Bookings b ON b.booking_id = a.Bookings_booking_id
             LEFT JOIN Users u ON u.user_id = b.Users_user_id WHERE 1=1`;
  const args = [];
  if (req.user.role !== 'admin') { sql += ' AND i.reported_by_id=?'; args.push(req.user.user_id); }
  if (req.query.search) {
    sql += ' AND CONCAT(v.brand," ",v.model," ",v.plate_no," ",COALESCE(b.ref,"")," ",i.description) LIKE ?';
    args.push('%' + req.query.search + '%');
  }
  const [rows] = await db.query(sql + ' ORDER BY i.incident_date DESC', args);
  res.json(rows.map((i) => ({
    incident_id: i.incident_id,
    vehicle_id: i.Vehicles_vehicle_id,
    booking_id: i.booking_id || null,
    incident_date: U.toIso(i.incident_date),
    description: i.description,
    estimated_cost: Number(i.estimated_cost),
    reported_by: i.reported_by,
    vehicle: U.mapVehicle(i),
    booking_ref: i.booking_ref || '—',
    customer: i.first_name ? i.first_name + ' ' + i.last_name : '—'
  })));
}));

router.post('/', U.wrap(async (req, res) => {
  const d = req.body || {};
  const [[v]] = await db.query('SELECT vehicle_id FROM Vehicles WHERE vehicle_id=?', [d.vehicle_id]);
  if (!v) return res.status(400).json({ message: 'Select the vehicle.' });
  const description = U.clean(d.description, 255);
  if (!description) return res.status(400).json({ message: 'Describe what happened.' });
  const when = new Date(d.incident_date || Date.now());
  if (isNaN(when)) return res.status(400).json({ message: 'The incident date is not valid.' });
  if (when.getTime() > Date.now() + 60 * 1000) return res.status(400).json({ message: 'The incident date cannot be in the future.' });
  const cost = U.money(d.estimated_cost);
  if (cost < 0) return res.status(400).json({ message: 'The estimated cost cannot be negative.' });

  let agreementId = null;
  if (d.booking_id) {
    const [[a]] = await db.query(
      `SELECT a.agreement_id, b.Vehicles_vehicle_id FROM Agreement a JOIN Bookings b ON b.booking_id=a.Bookings_booking_id
       WHERE b.booking_id=?`, [d.booking_id]);
    if (!a) return res.status(400).json({ message: 'That booking has no rental agreement.' });
    if (String(a.Vehicles_vehicle_id) !== String(d.vehicle_id)) return res.status(400).json({ message: 'That booking is for a different vehicle.' });
    agreementId = a.agreement_id;
  }
  await db.query(
    `INSERT INTO Incident (Vehicles_vehicle_id, Agreement_agreement_id, incident_date, description, estimated_cost, reported_by, reported_by_id)
     VALUES (?,?,?,?,?,?,?)`,
    [d.vehicle_id, agreementId, when, description, cost, req.user.full_name, req.user.user_id]);
  res.status(201).json({ message: 'Saved' });
}));

module.exports = router;
