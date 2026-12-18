// Maintenance (FR-FLT-04)  - mounted at /api/v1
const express = require('express');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

function mapEntry(m) {
  return {
    maintenance_id: m.maintenance_id,
    vehicle_id: m.Vehicles_vehicle_id,
    service_date: U.toIso(m.service_date),
    description: m.description,
    cost: Number(m.cost),
    done: !!m.done,
    recorded_by: m.recorded_by,
    vehicle: { vehicle_id: m.Vehicles_vehicle_id, plate_no: m.plate_no, brand: m.brand, model: m.model, type: m.type, status: m.vstatus, photo_url: m.photo_url }
  };
}

// GET /maintenance
router.get('/maintenance', authRequired, roleRequired('staff', 'admin'), U.wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT m.*, v.plate_no, v.brand, v.model, v.type, v.status AS vstatus, v.photo_url
     FROM Maintenance m JOIN Vehicles v ON v.vehicle_id = m.Vehicles_vehicle_id
     ORDER BY m.service_date DESC, m.maintenance_id DESC`);
  res.json(rows.map(mapEntry));
}));

// POST /vehicles/:id/maintenance  { service_date, description, cost, mark_under_maintenance }
router.post('/vehicles/:id/maintenance', authRequired, roleRequired('staff', 'admin'), U.wrap(async (req, res) => {
  const d = req.body || {};
  const [[v]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=? AND is_removed=0', [req.params.id]);
  if (!v) return res.status(400).json({ message: 'Select the vehicle.' });
  const description = U.clean(d.description, 255);
  const cost = U.money(d.cost);
  const date = new Date(d.service_date);
  if (!description) return res.status(400).json({ message: 'Describe the maintenance work.' });
  if (isNaN(date)) return res.status(400).json({ message: 'Enter the service date.' });
  if (d.cost === undefined || d.cost === '' || cost < 0) return res.status(400).json({ message: 'Enter the cost (0 or more).' });

  const underMaint = !!d.mark_under_maintenance;
  if (underMaint && v.status === 'Rented') {
    return res.status(400).json({ message: 'This vehicle is out on rent. Record its return first, then mark it Under Maintenance.' });
  }
  await db.query(
    'INSERT INTO Maintenance (Vehicles_vehicle_id, service_date, description, cost, done, recorded_by) VALUES (?,?,?,?,?,?)',
    [v.vehicle_id, date, description, cost, underMaint ? 0 : 1, req.user.full_name]);
  if (underMaint) await db.query("UPDATE Vehicles SET status='Under Maintenance' WHERE vehicle_id=?", [v.vehicle_id]);
  res.status(201).json({ message: 'Saved' });
}));

// PATCH /maintenance/:id  -> done; the car is free again when no other work is open
router.patch('/maintenance/:id', authRequired, roleRequired('staff', 'admin'), U.wrap(async (req, res) => {
  const [[m]] = await db.query('SELECT * FROM Maintenance WHERE maintenance_id=?', [req.params.id]);
  if (!m) return res.status(404).json({ message: 'Maintenance entry not found.' });
  await db.query('UPDATE Maintenance SET done=1 WHERE maintenance_id=?', [m.maintenance_id]);
  const [[open]] = await db.query('SELECT COUNT(*) n FROM Maintenance WHERE Vehicles_vehicle_id=? AND done=0', [m.Vehicles_vehicle_id]);
  if (!open.n) {
    await db.query("UPDATE Vehicles SET status='Available' WHERE vehicle_id=? AND status='Under Maintenance'", [m.Vehicles_vehicle_id]);
    await B.refreshVehicleStatus(m.Vehicles_vehicle_id);
  }
  res.json({ message: 'Done' });
}));

module.exports = router;
