// /api/v1/vehicles  (FR-BKG-01, FR-FLT-01 to FR-FLT-05)
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();
const TYPES = ['Compact Hatchback', 'Sedan', 'MPV', 'SUV', 'Van'];
const SET_BY_ADMIN = ['Available', 'Under Maintenance', 'Unavailable'];   // Reserved / Rented are set by the system
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'vehicles');
const MAX_PHOTOS = 6;

// GET /vehicles?search=&type=&seats=&transmission=&maxPrice=&status=&from=&to=   (public)
router.get('/', U.wrap(async (req, res) => {
  const f = req.query;
  let sql = 'SELECT * FROM Vehicles WHERE is_removed=0';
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
  const [rows] = await db.query(sql + ' ORDER BY daily_rate', args);

  const datesOk = f.from && f.to && !isNaN(new Date(f.from)) && !isNaN(new Date(f.to)) && new Date(f.to) > new Date(f.from);
  const list = [];
  for (const v of rows) {
    const copy = U.mapVehicle(v);
    if (datesOk) {
      copy.conflict = await B.conflict(db, v.vehicle_id, f.from, f.to);
      copy.free_on_dates = !copy.conflict;
    }
    const [active] = await db.query(
      "SELECT ref, status, pickup_date FROM Bookings WHERE Vehicles_vehicle_id=? AND status IN ('Approved','Ongoing') ORDER BY pickup_date",
      [v.vehicle_id]);
    copy.active_bookings = active.length;
    const cur = active.find((b) => b.status === 'Ongoing');
    const next = active.find((b) => b.status === 'Approved');
    copy.current_booking = cur ? cur.ref : null;
    copy.next_booking = next ? { ref: next.ref, pickup_date: U.toIso(next.pickup_date) } : null;
    list.push(copy);
  }
  res.json(list);
}));

// GET /vehicles/:id/schedule  - booked dates (public, no names)
router.get('/:id/schedule', U.wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT pickup_date, dropoff_date, status FROM Bookings
     WHERE Vehicles_vehicle_id=? AND status IN ('Approved','Ongoing') AND dropoff_date > NOW() - INTERVAL 1 DAY
     ORDER BY pickup_date`, [req.params.id]);
  res.json(rows.map((b) => ({ from: U.toIso(b.pickup_date), to: U.toIso(b.dropoff_date), status: b.status })));
}));

// GET /vehicles/:id  (public)
router.get('/:id', U.wrap(async (req, res) => {
  const [[v]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=? AND is_removed=0', [req.params.id]);
  if (!v) return res.status(404).json({ message: 'Vehicle not found.' });
  res.json(U.mapVehicle(v));
}));

// Check and clean the vehicle form
function readVehicle(d, existing) {
  const v = {};
  const text = { plate_no: 20, brand: 60, model: 60, type: 40, transmission: 20, fuel_type: 20 };
  for (const k of Object.keys(text)) if (d[k] !== undefined) v[k] = U.clean(d[k], text[k]);
  if (v.plate_no) v.plate_no = v.plate_no.toUpperCase();
  for (const k of ['year', 'seats', 'km_limit']) if (d[k] !== undefined && d[k] !== '') v[k] = parseInt(d[k], 10);
  for (const k of ['daily_rate', 'security_deposit', 'late_fee']) if (d[k] !== undefined && d[k] !== '') v[k] = U.money(d[k]);
  if (d.status !== undefined) v.status = d.status;
  if (d.photo_url !== undefined && /^(images\/cars\/[\w.-]+|https?:\/\/\S+)$/.test(d.photo_url)) v.photo_url = d.photo_url;

  const all = Object.assign({}, existing || {}, v);
  const need = ['plate_no', 'brand', 'model', 'type', 'seats', 'transmission', 'fuel_type', 'daily_rate', 'security_deposit', 'late_fee'];
  if (need.some((k) => all[k] === undefined || all[k] === '' || all[k] === null || Number.isNaN(all[k]))) return { error: 'Please fill in all fields.' };
  if (!TYPES.includes(all.type)) return { error: 'Choose a vehicle type.' };
  if (!['Automatic', 'Manual'].includes(all.transmission)) return { error: 'Choose a transmission.' };
  if (!(all.seats >= 1 && all.seats <= 30)) return { error: 'Seating capacity must be between 1 and 30.' };
  if (!(all.daily_rate > 0)) return { error: 'The daily rate must be more than zero.' };
  if (all.security_deposit < 0 || all.late_fee < 0) return { error: 'Rates cannot be negative.' };
  if (all.year && (all.year < 1990 || all.year > new Date().getFullYear() + 1)) return { error: 'The year is not valid.' };
  if (v.status !== undefined && !SET_BY_ADMIN.includes(v.status) && !(existing && existing.status === v.status)) {
    return { error: 'Status can only be set to Available, Under Maintenance or Unavailable.' };
  }
  return { v };
}

// Save an uploaded photo (data URL from the form) and return its public address
function savePhoto(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw Object.assign(new Error('The photo must be a PNG, JPG or WEBP picture.'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3 * 1024 * 1024) throw Object.assign(new Error('The photo is too big (3 MB max).'), { status: 400 });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = Date.now() + '-' + crypto.randomBytes(4).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return (process.env.API_URL || 'http://localhost:' + (process.env.PORT || 3000)) + '/uploads/vehicles/' + name;
}

// The form sends `photos`: the full list in order (cover first).
// Each item is a new picture (data URL) or an address we already have.
function savePhotoList(list) {
  if (!Array.isArray(list)) return null;
  if (list.length > MAX_PHOTOS) throw Object.assign(new Error('Up to ' + MAX_PHOTOS + ' photos per vehicle.'), { status: 400 });
  const ownUploads = (process.env.API_URL || 'http://localhost:' + (process.env.PORT || 3000)) + '/uploads/vehicles/';
  const out = [];
  for (const item of list) {
    const s = String(item || '');
    if (s.startsWith('data:image/')) out.push(savePhoto(s));
    else if (/^images\/cars\/[\w.-]+$/.test(s) || (s.startsWith(ownUploads) && /^[\w.-]+$/.test(s.slice(ownUploads.length)))) out.push(s);
    else throw Object.assign(new Error('One of the photos is not valid.'), { status: 400 });
  }
  return out;
}

// apply the photo fields of the request to the vehicle columns
function applyPhotos(body, v) {
  if (Array.isArray(body.photos)) {
    const list = savePhotoList(body.photos);
    v.photos = list.length ? JSON.stringify(list) : null;
    if (list.length) v.photo_url = list[0];
  } else if (body.photo) {
    v.photo_url = savePhoto(body.photo);
    v.photos = JSON.stringify([v.photo_url]);
  }
}

// POST /vehicles  (admin)
router.post('/', authRequired, roleRequired('admin'), U.wrap(async (req, res) => {
  const { v, error } = readVehicle(req.body || {});
  if (error) return res.status(400).json({ message: error });
  const [same] = await db.query('SELECT vehicle_id FROM Vehicles WHERE plate_no=?', [v.plate_no]);
  if (same.length) return res.status(400).json({ message: 'Another vehicle already uses plate number ' + v.plate_no + '.' });
  applyPhotos(req.body, v);
  v.status = v.status || 'Available';

  const cols = Object.keys(v);
  const [r] = await db.query(`INSERT INTO Vehicles (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((k) => v[k]));
  const [[row]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=?', [r.insertId]);
  res.status(201).json(U.mapVehicle(row));
}));

// PATCH /vehicles/:id  (admin) - details, rates or status
router.patch('/:id', authRequired, roleRequired('admin'), U.wrap(async (req, res) => {
  const id = req.params.id;
  const [[existing]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=? AND is_removed=0', [id]);
  if (!existing) return res.status(404).json({ message: 'Vehicle not found.' });
  const d = Object.assign({}, req.body);
  delete d.vehicle_id;
  delete d.photos;
  const { v, error } = readVehicle(d, U.mapVehicle(existing));
  if (error) return res.status(400).json({ message: error });
  if (v.plate_no) {
    const [same] = await db.query('SELECT vehicle_id FROM Vehicles WHERE plate_no=? AND vehicle_id<>?', [v.plate_no, id]);
    if (same.length) return res.status(400).json({ message: 'Another vehicle already uses plate number ' + v.plate_no + '.' });
  }
  applyPhotos(req.body, v);
  // a car that is out on rent can't be switched to another status by hand
  if (v.status && v.status !== existing.status && existing.status === 'Rented') {
    return res.status(400).json({ message: 'This vehicle is out on rent. Record its return first.' });
  }

  const cols = Object.keys(v);
  if (cols.length) await db.query(`UPDATE Vehicles SET ${cols.map((k) => k + '=?').join(', ')} WHERE vehicle_id=?`, [...cols.map((k) => v[k]), id]);
  if (v.status === 'Available') await B.refreshVehicleStatus(id);
  const [[row]] = await db.query('SELECT * FROM Vehicles WHERE vehicle_id=?', [id]);
  res.json(U.mapVehicle(row));
}));

// DELETE /vehicles/:id  (admin) - blocked when it has an ongoing or upcoming booking (FR-FLT-01)
// A vehicle with past rentals is hidden instead of deleted, so reports keep its history.
router.delete('/:id', authRequired, roleRequired('admin'), U.wrap(async (req, res) => {
  const id = req.params.id;
  const [busy] = await db.query("SELECT ref FROM Bookings WHERE Vehicles_vehicle_id=? AND status IN ('Approved','Ongoing')", [id]);
  if (busy.length) return res.status(400).json({ message: 'Cannot remove: this vehicle has an ongoing or upcoming booking (' + busy[0].ref + ').' });

  const [[used]] = await db.query(
    `SELECT (SELECT COUNT(*) FROM Bookings WHERE Vehicles_vehicle_id=?) +
            (SELECT COUNT(*) FROM Maintenance WHERE Vehicles_vehicle_id=?) +
            (SELECT COUNT(*) FROM Incident WHERE Vehicles_vehicle_id=?) AS n`, [id, id, id]);
  if (used.n > 0) {
    await db.query("UPDATE Vehicles SET is_removed=1, status='Unavailable', plate_no=CONCAT(plate_no,' (removed ',vehicle_id,')') WHERE vehicle_id=?", [id]);
  } else {
    await db.query('DELETE FROM Vehicles WHERE vehicle_id=?', [id]);
  }
  res.json({ message: 'Vehicle removed' });
}));

module.exports = router;
