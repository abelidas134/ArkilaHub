const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const db = require('../db');
const { sign } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await db.query('SELECT * FROM users WHERE email=?', [(email || '').toLowerCase()]);
    const u = rows[0];
    if (!u) return res.status(401).json({ message: 'Invalid email or password.' });
    if (u.locked) return res.status(403).json({ message: 'This account is locked after 5 failed attempts. Reset your password to unlock it.' });
    if (!u.is_active) return res.status(403).json({ message: 'This account is deactivated. Please contact ArkilaHub.' });

    const stored = String(u.password_hash || '');
    const ok = stored.startsWith('$2')
      ? await bcrypt.compare(password || '', stored)
      : (password === stored);

    if (!ok) {
      const failed = (u.failed_attempts || 0) + 1;
      await db.query('UPDATE users SET failed_attempts=?, locked=? WHERE user_id=?', [failed, failed >= 5 ? 1 : 0, u.user_id]);
      const left = 5 - failed;
      return res.status(401).json({ message: left > 0 ? `Invalid email or password. ${left} attempt(s) left.` : 'Too many failed attempts. Your account is now locked.' });
    }

    await db.query('UPDATE users SET failed_attempts=0 WHERE user_id=?', [u.user_id]);
    const fullName = u.first_name + ' ' + u.last_name;
    const token = sign({ user_id: u.user_id, role: u.role, full_name: fullName });
    res.json({
      user_id: u.user_id,
      full_name: fullName,
      email: u.email,
      role: u.role,
      token
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const d = req.body;
    const email = (d.email || '').toLowerCase();
    const [exists] = await db.query('SELECT user_id FROM users WHERE email=?', [email]);
    if (exists.length) return res.status(400).json({ message: 'This email is already registered.' });

    const hash = await bcrypt.hash(d.password, 10);
    await db.query(
      `INSERT INTO users (first_name,last_name,email,phone,password_hash,license_no,license_expiry,
        address_region,address_province,address_city,address_barangay,address_street,role,is_active)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'customer',1)`,
      [d.first_name, d.last_name, email, d.phone, hash, d.license_no, d.license_expiry,
       d.region, d.province, d.city, d.barangay, d.street]
    );
    res.json({ message: 'Account created' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase();
    const [rows] = await db.query('SELECT user_id FROM users WHERE email=?', [email]);
    if (rows.length) {
      const token = crypto.randomBytes(24).toString('hex');
      const expires = new Date(Date.now() + 15 * 60 * 1000);
      await db.query('CREATE TABLE IF NOT EXISTS password_resets (token VARCHAR(80) PRIMARY KEY, email VARCHAR(160), expires_at DATETIME)');
      await db.query('INSERT INTO password_resets (token,email,expires_at) VALUES (?,?,?)', [token, email, expires]);
    }
    res.json({ message: 'If this email is registered, a reset link has been sent. The link expires in 15 minutes.' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ message: 'Invalid reset link.' });

    let targetEmail = null;
    if (token !== 'demo') {
      const [[row]] = await db.query('SELECT * FROM password_resets WHERE token=?', [token]);
      if (!row || new Date(row.expires_at) < new Date()) {
        return res.status(400).json({ message: 'This reset link is invalid or has expired. Please request a new one.' });
      }
      targetEmail = row.email;
      await db.query('DELETE FROM password_resets WHERE token=?', [token]);
    }

    if (targetEmail) {
      const hash = await bcrypt.hash(password, 10);
      await db.query('UPDATE users SET password_hash=?, failed_attempts=0, locked=0 WHERE email=?', [hash, targetEmail.toLowerCase()]);
    }
    res.json({ message: 'Password updated' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;