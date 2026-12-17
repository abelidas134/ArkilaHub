const express = require('express');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');
const { mapVehicle } = require('./vehicles');

const router = express.Router();

function toIso(x) { return x ? new Date(x).toISOString() : null; }

// GET /incidents  (FR-RPT-04)
router.get('/', authRequired, roleRequired('staff', 'admin'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM incidents ORDER BY incident_date DESC');
    const list = [];
    for (const i of rows) {
      const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [i.vehicle_id]);
      let ref = '—';
      let customer = '—';
      if (i.booking_id) {
        const [[b]] = await db.query('SELECT b.ref, u.first_name, u.last_name FROM bookings b JOIN users u ON u.user_id=b.user_id WHERE b.booking_id=?', [i.booking_id]);
        if (b) { ref = b.ref; customer = b.first_name + ' ' + b.last_name; }
      }
      list.push({
        incident_id: i.incident_id,
        vehicle_id: i.vehicle_id,
        booking_id: i.booking_id,
        incident_date: toIso(i.incident_date),
        description: i.description,
        estimated_cost: Number(i.estimated_cost),
        reported_by: i.reported_by,
        vehicle: v ? mapVehicle(v) : null,
        booking_ref: ref,
        customer
      });
    }
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /incidents  (FR-RPT-04)
router.post('/', authRequired, roleRequired('staff', 'admin'), async (req, res) => {
  try {
    const d = req.body;
    const [[v]] = await db.query('SELECT vehicle_id FROM vehicles WHERE vehicle_id=?', [d.vehicle_id]);
    if (!v) return res.status(400).json({ message: 'Select the vehicle.' });
    if (!d.description || !String(d.description).trim()) return res.status(400).json({ message: 'Describe what happened.' });
    const when = new Date(d.incident_date || Date.now());
    if (isNaN(when)) return res.status(400).json({ message: 'The incident date is not valid.' });
    if (when.getTime() > Date.now() + 60 * 1000) return res.status(400).json({ message: 'The incident date cannot be in the future.' });
    if (Number(d.estimated_cost || 0) < 0) return res.status(400).json({ message: 'The estimated cost cannot be negative.' });
    if (d.booking_id) {
      const [[b]] = await db.query('SELECT booking_id FROM bookings WHERE booking_id=?', [d.booking_id]);
      if (!b) return res.status(400).json({ message: 'Booking not found.' });
    }
    await db.query(
      'INSERT INTO incidents (vehicle_id,booking_id,incident_date,description,estimated_cost,reported_by) VALUES (?,?,?,?,?,?)',
      [d.vehicle_id, d.booking_id || null, when, String(d.description).trim(), Number(d.estimated_cost || 0), d.reported_by || req.user.full_name]
    );
    res.json({ message: 'Saved' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
