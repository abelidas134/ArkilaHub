const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

function toIso(x) { return x ? new Date(x).toISOString() : null; }

function publicUser(u) {
  return {
    user_id: u.user_id,
    first_name: u.first_name,
    last_name: u.last_name,
    full_name: u.first_name + ' ' + u.last_name,
    email: u.email,
    phone: u.phone,
    license_no: u.license_no,
    license_expiry: u.license_expiry ? new Date(u.license_expiry).toISOString().slice(0, 10) : null,
    address: (u.address_region || u.address_city) ? {
      region: u.address_region,
      province: u.address_province,
      city: u.address_city,
      barangay: u.address_barangay,
      street: u.address_street
    } : null,
    role: u.role,
    is_active: !!u.is_active,
    locked: !!u.locked,
    status: u.locked ? 'Locked' : (u.is_active ? 'Active' : 'Deactivated'),
    created_at: toIso(u.created_at)
  };
}

router.get('/', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const role = req.query.role || 'customer';
    const [rows] = await db.query('SELECT * FROM users WHERE role=?', [role]);
    const list = [];
    for (const u of rows) {
      const pu = publicUser(u);
      const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM bookings WHERE user_id=?', [u.user_id]);
      pu.bookings = n;
      list.push(pu);
    }
    res.json(list);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/staff', authRequired, roleRequired('admin'), async (req, res) => {
  try {
    const d = req.body;
    const email = (d.email || '').toLowerCase();
    const [exists] = await db.query('SELECT user_id FROM users WHERE email=?', [email]);
    if (exists.length) return res.status(400).json({ message: 'This email is already registered.' });
    const temp = 'Temp' + Math.floor(1000 + Math.random() * 9000) + '!';
    const hash = await bcrypt.hash(temp, 10);
    await db.query(
      "INSERT INTO users (first_name,last_name,email,phone,password_hash,role,is_active) VALUES (?,?,?,?,?,'staff',1)",
      [d.first_name, d.last_name, email, d.phone, hash]
    );
    res.json({ temp_password: temp });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id/rentals', authRequired, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM bookings WHERE user_id=? ORDER BY created_at DESC', [req.params.id]);
    const list = [];
    for (const b of rows) {
      const [[v]] = await db.query('SELECT * FROM vehicles WHERE vehicle_id=?', [b.vehicle_id]);
      const j = (x) => x ? (typeof x === 'string' ? JSON.parse(x) : x) : null;
      list.push({
        booking_id: b.booking_id,
        ref: b.ref,
        status: b.status,
        rental_status: b.rental_status,
        payment_status: b.payment_status,
        pickup_date: toIso(b.pickup_date),
        return_date: toIso(b.return_date),
        total_fee: Number(b.total_fee),
        deposit: Number(b.deposit),
        paid_amount: Number(b.paid_amount),
        days: b.days,
        daily_rate: Number(b.daily_rate),
        agreement_no: b.agreement_no,
        invoice_no: b.invoice_no,
        charges: j(b.charges),
        pickup_record: j(b.pickup_record),
        return_record: j(b.return_record),
        vehicle: v ? {
          vehicle_id: v.vehicle_id,
          brand: v.brand,
          model: v.model,
          type: v.type,
          plate_no: v.plate_no,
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

router.get('/:id', authRequired, async (req, res) => {
  try {
    const [[u]] = await db.query('SELECT * FROM users WHERE user_id=?', [req.params.id]);
    if (!u) return res.status(404).json({ message: 'User not found.' });
    res.json(publicUser(u));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.patch('/:id', authRequired, async (req, res) => {
  try {
    const id = req.params.id;
    const c = req.body;
    const [[u]] = await db.query('SELECT * FROM users WHERE user_id=?', [id]);
    if (!u) return res.status(404).json({ message: 'User not found.' });

    if (c.reset_password) {
      const temp = 'Temp' + Math.floor(1000 + Math.random() * 9000) + '!';
      const hash = await bcrypt.hash(temp, 10);
      await db.query('UPDATE users SET password_hash=?, locked=0, failed_attempts=0 WHERE user_id=?', [hash, id]);
      return res.json({ temp_password: temp });
    }

    const fields = [];
    const vals = [];
    ['first_name','last_name','phone','license_no','license_expiry'].forEach(k => {
      if (c[k] !== undefined) { fields.push(k + '=?'); vals.push(c[k]); }
    });
    if (c.email !== undefined) {
      const email = c.email.toLowerCase();
      const [other] = await db.query('SELECT user_id FROM users WHERE email=? AND user_id<>?', [email, id]);
      if (other.length) return res.status(400).json({ message: 'This email is already used by another account.' });
      fields.push('email=?');
      vals.push(email);
    }
    if (c.address) {
      fields.push('address_region=?','address_province=?','address_city=?','address_barangay=?','address_street=?');
      vals.push(c.address.region, c.address.province, c.address.city, c.address.barangay, c.address.street);
    }
    if (c.is_active !== undefined) {
      fields.push('is_active=?');
      vals.push(c.is_active ? 1 : 0);
      if (c.is_active) { fields.push('locked=0','failed_attempts=0'); }
    }
    if (fields.length) {
      vals.push(id);
      await db.query('UPDATE users SET ' + fields.join(',') + ' WHERE user_id=?', vals);
    }
    const [[updated]] = await db.query('SELECT * FROM users WHERE user_id=?', [id]);
    res.json(publicUser(updated));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.patch('/:id/password', authRequired, async (req, res) => {
  try {
    const { current, password } = req.body;
    const [[u]] = await db.query('SELECT * FROM users WHERE user_id=?', [req.params.id]);
    if (!u) return res.status(404).json({ message: 'User not found.' });
    const stored = String(u.password_hash || '');
    const ok = stored.startsWith('$2')
      ? await bcrypt.compare(current || '', stored)
      : (current === stored);
    if (!ok) return res.status(400).json({ message: 'Your current password is incorrect.' });
    const hash = await bcrypt.hash(password, 10);
    await db.query('UPDATE users SET password_hash=? WHERE user_id=?', [hash, u.user_id]);
    res.json({ message: 'Password changed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;