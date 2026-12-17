const express = require('express');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

function toIso(x) { return x ? new Date(x).toISOString() : null; }

function mapVehicle(v) {
  return {
    vehicle_id: v.vehicle_id,
    plate_no: v.plate_no,
    brand: v.brand,
    model: v.model,
    type: v.type,
    year: v.year,
    seats: v.seats,
    transmission: v.transmission,
    fuel_type: v.fuel_type,
    daily_rate: Number(v.daily_rate),
    security_deposit: Number(v.security_deposit),
    late_fee: Number(v.late_fee),
    km_limit: v.km_limit,
    status: v.status,
    photo_url: v.photo_url,
    rating: v.rating ? Number(v.rating) : null,
    reviews: v.reviews
  };
}

async function conflict(vehicleId, from, to, ignoreId) {
  const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [vehicleId]);
  if (!v) return 'Vehicle not found.';
  if (v.status === 'Under Maintenance') return 'The vehicle is under maintenance on the selected dates.';
  if (v.status === 'Unavailable') return 'The vehicle is not available for booking right now.';
  const [rows] = await db.query(
    "SELECT * FROM bookings WHERE vehicle_id=? AND booking_id<>? AND status IN ('Approved','Ongoing')",
    [vehicleId, ignoreId || 0]
  );
  const a = new Date(from).getTime();
  const z = new Date(to).getTime();
  for (const b of rows) {
    let bEnd = new Date(b.return_date).getTime();
    if (b.status === 'Ongoing' && !b.return_record) bEnd = Math.max(bEnd, Date.now());
    if (new Date(b.pickup_date).getTime() < z && a < bEnd) {
      return `The vehicle is already booked from ${toIso(b.pickup_date)} to ${toIso(b.return_date)}.`;
    }
  }
  return null;
}

router.get('/', async (req, res) => {
  try {
    const f = req.query;
    let sql = 'SELECT * FROM vehicles WHERE 1=1';
    const args = [];
    if (f.type) { sql += ' AND type=?'; args.push(f.type); }
    if (f.transmission) { sql += ' AND transmission=?'; args.push(f.transmission); }
    if (f.seats) { sql += ' AND seats>=?'; args.push(Number(f.seats)); }
    if (f.maxPrice) { sql += ' AND daily_rate<=?'; args.push(Number(f.maxPrice)); }
    if (f.status) { sql += ' AND status=?'; args.push(f.status); }
    if (f.search) {
      sql += ' AND CONCAT(brand," ",model," ",type," ",plate_no," ",transmission) LIKE ?';
      args.push('%' + f.search + '%');
    }
    const [rows] = await db.query(sql, args);
    const list = [];
    for (const v of rows) {
      const copy = mapVehicle(v);
      if (f.from && f.to) {
        copy.conflict = await conflict(v.vehicle_id, f.from, f.to);
        copy.free_on_dates = !copy.conflict;
      }
      const [active] = await db.query(
        "SELECT * FROM bookings WHERE vehicle_id=? AND status IN ('Approved','Ongoing') ORDER BY pickup_date",
        [v.vehicle_id]
      );
      copy.active_bookings = active.length;
      const cur = active.find(b => b.status === 'Ongoing');
      copy.current_booking = cur ? cur.ref : null;
      const next = active.find(b => b.status === 'Approved');
      copy.next_booking = next ? { ref: next.ref, pickup_date: toIso(next.pickup_date) } : null;
      list.push(copy);
    }
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id/schedule', async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT pickup_date, return_date, status FROM bookings WHERE vehicle_id=? AND status IN ('Approved','Ongoing') ORDER BY pickup_date",
      [req.params.id]
    );
    res.json(rows.map(b => ({ from: toIso(b.pickup_date), to: toIso(b.return_date), status: b.status })));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [req.params.id]);
    if (!v) return res.status(404).json({ message: 'Vehicle not found.' });
    res.json(mapVehicle(v));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const d = req.body;
    const [same] = await db.query('SELECT vehicle_id FROM vehicles WHERE plate_no=?', [d.plate_no]);
    if (same.length) return res.status(400).json({ message: 'Another vehicle already uses plate number ' + d.plate_no + '.' });
    const [r] = await db.query(
      `INSERT INTO vehicles (plate_no,brand,model,type,year,seats,transmission,fuel_type,daily_rate,security_deposit,late_fee,km_limit,status,photo_url)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [d.plate_no, d.brand, d.model, d.type, d.year, d.seats, d.transmission, d.fuel_type, d.daily_rate, d.security_deposit, d.late_fee, d.km_limit, d.status || 'Available', d.photo_url]
    );
    const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [r.insertId]);
    res.json(mapVehicle(v));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.patch('/:id', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const id = req.params.id;
    const d = req.body;
    if (d.plate_no) {
      const [same] = await db.query('SELECT vehicle_id FROM vehicles WHERE plate_no=? AND vehicle_id<>?', [d.plate_no, id]);
      if (same.length) return res.status(400).json({ message: 'Another vehicle already uses plate number ' + d.plate_no + '.' });
    }
    const cols = ['plate_no','brand','model','type','year','seats','transmission','fuel_type','daily_rate','security_deposit','late_fee','km_limit','status','photo_url'];
    const fields = [];
    const vals = [];
    cols.forEach(k => { if (d[k] !== undefined) { fields.push(k + '=?'); vals.push(d[k]); } });
    if (fields.length) {
      vals.push(id);
      await db.query('UPDATE vehicles SET ' + fields.join(',') + ' WHERE vehicle_id=?', vals);
    }
    const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [id]);
    res.json(mapVehicle(v));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/:id', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const [busy] = await db.query("SELECT ref FROM bookings WHERE vehicle_id=? AND status IN ('Approved','Ongoing')", [req.params.id]);
    if (busy.length) return res.status(400).json({ message: 'Cannot remove: this vehicle has an ongoing or upcoming booking (' + busy[0].ref + ').' });
    await db.query('DELETE FROM vehicles WHERE vehicle_id=?', [req.params.id]);
    res.json({ message: 'Vehicle removed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
module.exports.conflict = conflict;
module.exports.mapVehicle = mapVehicle;