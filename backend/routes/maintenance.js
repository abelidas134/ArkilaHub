const express = require('express');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

function toIso(x) { return x ? new Date(x).toISOString() : null; }

router.get('/maintenance', authRequired, roleRequired('staff','admin'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM maintenance ORDER BY service_date DESC');
    const list = [];
    for (const m of rows) {
      const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [m.vehicle_id]);
      list.push({
        maintenance_id: m.maintenance_id,
        vehicle_id: m.vehicle_id,
        service_date: toIso(m.service_date),
        description: m.description,
        cost: Number(m.cost),
        done: !!m.done,
        recorded_by: m.recorded_by,
        vehicle: v ? {
          vehicle_id: v.vehicle_id,
          plate_no: v.plate_no,
          brand: v.brand,
          model: v.model,
          type: v.type,
          status: v.status,
          photo_url: v.photo_url
        } : null
      });
    }
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/vehicles/:id/maintenance', authRequired, roleRequired('staff','admin'), async (req, res) => {
  try {
    const d = req.body;
    await db.query(
      'INSERT INTO maintenance (vehicle_id,service_date,description,cost,done,recorded_by) VALUES (?,?,?,?,?,?)',
      [req.params.id, d.service_date, d.description, Number(d.cost), d.mark_under_maintenance ? 0 : 1, d.recorded_by || req.user.full_name || null]
    );
    if (d.mark_under_maintenance) {
      await db.query("UPDATE vehicles SET status='Under Maintenance' WHERE vehicle_id=? AND status<>'Rented'", [req.params.id]);
    }
    res.json({ message: 'Saved' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.patch('/maintenance/:id', authRequired, roleRequired('staff','admin'), async (req, res) => {
  try {
    const [[m]] = await db.query('SELECT * FROM maintenance WHERE maintenance_id=?', [req.params.id]);
    if (!m) return res.status(404).json({ message: 'Not found.' });
    await db.query('UPDATE maintenance SET done=1 WHERE maintenance_id=?', [m.maintenance_id]);
    const [open] = await db.query('SELECT maintenance_id FROM maintenance WHERE vehicle_id=? AND done=0', [m.vehicle_id]);
    if (!open.length) {
      await db.query("UPDATE vehicles SET status='Available' WHERE vehicle_id=? AND status='Under Maintenance'", [m.vehicle_id]);
    }
    res.json({ message: 'Done' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;