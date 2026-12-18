// /api/v1/users  (FR-ACC-04, FR-ACC-05, FR-ACC-06)
const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const { authRequired, roleRequired, selfOr } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

function tempPassword() {
  return 'Temp' + crypto.randomInt(1000, 9999) + '!' + crypto.randomBytes(2).toString('hex');
}

// GET /users?role=staff|customer   admin: both; staff: customers only (for rental history)
router.get('/', roleRequired('staff', 'admin'), U.wrap(async (req, res) => {
  const role = req.query.role === 'staff' ? 'staff' : 'customer';
  if (role === 'staff' && req.user.role !== 'admin') return res.status(403).json({ message: 'You do not have access to this.' });

  const params = [role];
  let sql = `SELECT u.*, (SELECT COUNT(*) FROM Bookings b WHERE b.Users_user_id=u.user_id) AS bookings
             FROM Users u WHERE u.role=?`;
  if (req.query.search) {
    sql += ' AND CONCAT(u.first_name," ",u.last_name," ",u.email," ",COALESCE(u.phone,"")) LIKE ?';
    params.push('%' + req.query.search + '%');
  }
  const [rows] = await db.query(sql + ' ORDER BY u.first_name, u.last_name', params);
  res.json(rows.map((u) => Object.assign(U.publicUser(u), { bookings: u.bookings })));
}));

// POST /users/staff  -> { temp_password }
router.post('/staff', roleRequired('admin'), U.wrap(async (req, res) => {
  const d = req.body || {};
  const first = U.clean(d.first_name, 80);
  const last = U.clean(d.last_name, 80);
  const email = U.clean(d.email, 160).toLowerCase();
  const phone = U.clean(d.phone, 30);
  if (!first || !last || !email || !phone) return res.status(400).json({ message: 'Please fill in all fields.' });
  if (!U.validEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });

  const [exists] = await db.query('SELECT user_id FROM Users WHERE email=?', [email]);
  if (exists.length) return res.status(400).json({ message: 'This email is already registered.' });

  const temp = tempPassword();
  await db.query(
    "INSERT INTO Users (first_name, last_name, email, phone, password_hash, role, is_active) VALUES (?,?,?,?,?,'staff',1)",
    [first, last, email, phone, await bcrypt.hash(temp, 10)]);
  res.status(201).json({ temp_password: temp });
}));

// GET /users/:id/rentals  - own history, or any customer's for staff/admin (FR-ACC-06)
router.get('/:id/rentals', selfOr('staff', 'admin'), U.wrap(async (req, res) => {
  const [rows] = await db.query(B.BOOKING_SELECT + ' WHERE b.Users_user_id=? ORDER BY b.created_at DESC', [req.params.id]);
  res.json(await Promise.all(rows.map(B.mapBooking)));
}));

// GET /users/:id  - own profile, or anyone for staff/admin
router.get('/:id', selfOr('staff', 'admin'), U.wrap(async (req, res) => {
  const [[u]] = await db.query('SELECT * FROM Users WHERE user_id=?', [req.params.id]);
  if (!u) return res.status(404).json({ message: 'User not found.' });
  res.json(U.publicUser(u));
}));

// PATCH /users/:id
//   the user themself: profile fields (FR-ACC-05)
//   admin: also { is_active } and { reset_password: true } (FR-ACC-04)
router.patch('/:id', selfOr('admin'), U.wrap(async (req, res) => {
  const id = Number(req.params.id);
  const c = req.body || {};
  const isAdmin = req.user.role === 'admin';
  const [[u]] = await db.query('SELECT * FROM Users WHERE user_id=?', [id]);
  if (!u) return res.status(404).json({ message: 'User not found.' });

  // ----- admin actions -----
  if (c.reset_password !== undefined || c.is_active !== undefined) {
    if (!isAdmin) return res.status(403).json({ message: 'You do not have access to this.' });
    if (id === req.user.user_id) return res.status(400).json({ message: 'You cannot change your own account here.' });
    if (u.role === 'admin') return res.status(400).json({ message: 'Admin accounts are managed in the database.' });

    if (c.reset_password) {
      if (u.role !== 'staff') return res.status(400).json({ message: 'Customers reset their own password with "Forgot password".' });
      const temp = tempPassword();
      await db.query('UPDATE Users SET password_hash=?, locked=0, failed_attempts=0 WHERE user_id=?', [await bcrypt.hash(temp, 10), id]);
      return res.json({ temp_password: temp });
    }
    const active = c.is_active ? 1 : 0;
    await db.query(
      active ? 'UPDATE Users SET is_active=1, locked=0, failed_attempts=0 WHERE user_id=?' : 'UPDATE Users SET is_active=0 WHERE user_id=?',
      [id]);
  }

  // ----- profile fields -----
  const fields = [];
  const vals = [];
  const text = { first_name: 80, last_name: 80, phone: 30, license_no: 40 };
  for (const k of Object.keys(text)) {
    if (c[k] !== undefined) {
      const v = U.clean(c[k], text[k]);
      if (!v && (k === 'first_name' || k === 'last_name')) return res.status(400).json({ message: 'Name cannot be empty.' });
      fields.push(k + '=?');
      vals.push(v);
    }
  }
  if (c.phone !== undefined && !U.validPhone(c.phone)) return res.status(400).json({ message: 'Please enter a valid mobile number.' });
  if (c.license_expiry !== undefined) {
    if (isNaN(new Date(c.license_expiry))) return res.status(400).json({ message: 'The license expiry date is not valid.' });
    fields.push('license_expiry=?');
    vals.push(U.clean(c.license_expiry, 10));
  }
  if (c.email !== undefined) {
    const email = U.clean(c.email, 160).toLowerCase();
    if (!U.validEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    const [other] = await db.query('SELECT user_id FROM Users WHERE email=? AND user_id<>?', [email, id]);
    if (other.length) return res.status(400).json({ message: 'This email is already used by another account.' });
    fields.push('email=?');
    vals.push(email);
  }
  if (c.address) {
    const a = c.address;
    if (!a.region || !a.province || !a.city || !a.barangay || !a.street) return res.status(400).json({ message: 'Please complete your address.' });
    fields.push('address_region=?', 'address_province=?', 'address_city=?', 'address_barangay=?', 'address_street=?');
    vals.push(U.clean(a.region, 120), U.clean(a.province, 120), U.clean(a.city, 120), U.clean(a.barangay, 120), U.clean(a.street, 160));
  }
  if (fields.length) {
    vals.push(id);
    await db.query('UPDATE Users SET ' + fields.join(', ') + ' WHERE user_id=?', vals);
  }

  const [[updated]] = await db.query('SELECT * FROM Users WHERE user_id=?', [id]);
  res.json(U.publicUser(updated));
}));

// PATCH /users/:id/password  { current, password }  - only the user themself
router.patch('/:id/password', U.wrap(async (req, res) => {
  if (String(req.user.user_id) !== String(req.params.id)) return res.status(403).json({ message: 'You do not have access to this.' });
  const weak = U.passwordProblem(req.body.password);
  if (weak) return res.status(400).json({ message: weak });
  const [[u]] = await db.query('SELECT password_hash FROM Users WHERE user_id=?', [req.params.id]);
  if (!(await bcrypt.compare(String(req.body.current || ''), u.password_hash))) {
    return res.status(400).json({ message: 'Your current password is incorrect.' });
  }
  await db.query('UPDATE Users SET password_hash=? WHERE user_id=?', [await bcrypt.hash(req.body.password, 10), req.params.id]);
  res.json({ message: 'Password changed' });
}));

module.exports = router;
