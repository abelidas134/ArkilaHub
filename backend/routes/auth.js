// /api/v1/auth  - register, log in, forgot and reset password (FR-ACC-01, 02, 07)
const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const db = require('../db');
const U = require('../lib/util');
const { sign } = require('../middleware/auth');
const { sendMail } = require('../lib/mailer');

const router = express.Router();
const MAX_TRIES = 5;          // NFR-05
const RESET_MINUTES = 15;     // NFR-05

// POST /auth/login  { email, password }  -> { user_id, full_name, email, role, token }
router.post('/login', U.wrap(async (req, res) => {
  const email = U.clean(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Please enter your email and password.' });

  const [[u]] = await db.query('SELECT * FROM Users WHERE email=?', [email]);
  if (!u) return res.status(401).json({ message: 'Invalid email or password.' });
  if (u.locked) return res.status(403).json({ message: 'This account is locked after 5 failed attempts. Reset your password to unlock it.' });
  if (!u.is_active) return res.status(403).json({ message: 'This account is deactivated. Please contact ArkilaHub.' });

  const ok = await bcrypt.compare(password, u.password_hash);
  if (!ok) {
    const failed = u.failed_attempts + 1;
    await db.query('UPDATE Users SET failed_attempts=?, locked=? WHERE user_id=?', [failed, failed >= MAX_TRIES ? 1 : 0, u.user_id]);
    const left = MAX_TRIES - failed;
    return res.status(401).json({
      message: left > 0 ? `Invalid email or password. ${left} attempt(s) left.` : 'Too many failed attempts. Your account is now locked. Reset your password to unlock it.'
    });
  }

  await db.query('UPDATE Users SET failed_attempts=0 WHERE user_id=?', [u.user_id]);
  const user = { user_id: u.user_id, full_name: u.full_name, role: u.role };
  res.json({ user_id: u.user_id, full_name: u.full_name, email: u.email, role: u.role, token: sign(user) });
}));

// POST /auth/register  -> new customer account
router.post('/register', U.wrap(async (req, res) => {
  const d = req.body || {};
  const data = {
    first_name: U.clean(d.first_name, 80),
    last_name: U.clean(d.last_name, 80),
    email: U.clean(d.email, 160).toLowerCase(),
    phone: U.clean(d.phone, 30),
    license_no: U.clean(d.license_no, 40),
    license_expiry: U.clean(d.license_expiry, 10),
    region: U.clean(d.region, 120),
    province: U.clean(d.province, 120),
    city: U.clean(d.city, 120),
    barangay: U.clean(d.barangay, 120),
    street: U.clean(d.street, 160)
  };

  const missing = Object.keys(data).filter((k) => !data[k]);
  if (missing.length) return res.status(400).json({ message: 'Please fill in all fields.', fields: missing });
  if (!U.validEmail(data.email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (!U.validPhone(data.phone)) return res.status(400).json({ message: 'Please enter a valid mobile number (e.g. 0917 123 4567).' });
  const weak = U.passwordProblem(d.password);
  if (weak) return res.status(400).json({ message: weak });
  if (d.confirm_password !== undefined && d.confirm_password !== d.password) return res.status(400).json({ message: 'Passwords do not match.' });
  if (isNaN(new Date(data.license_expiry)) || new Date(data.license_expiry) < new Date()) {
    return res.status(400).json({ message: "Your driver's license has expired." });
  }
  if (!d.consent) return res.status(400).json({ message: 'Please agree to the data privacy notice to continue.' });

  const [exists] = await db.query('SELECT user_id FROM Users WHERE email=?', [data.email]);
  if (exists.length) return res.status(400).json({ message: 'This email is already registered.' });

  const hash = await bcrypt.hash(d.password, 10);
  await db.query(
    `INSERT INTO Users (first_name, last_name, email, phone, password_hash, license_no, license_expiry,
       address_region, address_province, address_city, address_barangay, address_street, role, is_active, privacy_consent_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'customer',1,NOW())`,
    [data.first_name, data.last_name, data.email, data.phone, hash, data.license_no, data.license_expiry,
      data.region, data.province, data.city, data.barangay, data.street]);
  res.status(201).json({ message: 'Account created' });
}));

// POST /auth/forgot-password  { email }  - same answer whether or not the email exists
router.post('/forgot-password', U.wrap(async (req, res) => {
  const email = U.clean(req.body.email, 160).toLowerCase();
  const answer = { message: 'If this email is registered, a reset link has been sent. The link expires in 15 minutes.' };
  if (!U.validEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });

  const [[u]] = await db.query('SELECT user_id, first_name, email FROM Users WHERE email=?', [email]);
  if (u) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');   // only the hash is stored
    await db.query('UPDATE Users SET reset_token_hash=?, reset_expires=NOW() + INTERVAL ? MINUTE WHERE user_id=?', [hash, RESET_MINUTES, u.user_id]);

    const link = (process.env.FRONTEND_URL || 'http://127.0.0.1:5500') + '/reset-password.html?token=' + token;
    try {
      await sendMail(u.email, 'Reset your ArkilaHub password',
        `Hi ${u.first_name},\n\nUse this link to set a new password. It expires in ${RESET_MINUTES} minutes:\n${link}\n\nIf you did not ask for this, you can ignore this email.\n\nArkilaHub`,
        `<p>Hi ${u.first_name},</p><p>Use this link to set a new password. It expires in ${RESET_MINUTES} minutes:</p>
         <p><a href="${link}" style="background:#451010;color:#F8F7DE;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p>
         <p>If you did not ask for this, you can ignore this email.</p><p>ArkilaHub</p>`);
    } catch (e) {
      // NFR-08: log it and give the same answer, so the user can simply ask again
      console.error('[mail] could not send the reset email:', e.message);
    }
  }
  res.json(answer);
}));

// POST /auth/reset-password  { token, password }
router.post('/reset-password', U.wrap(async (req, res) => {
  const token = String(req.body.token || '');
  const weak = U.passwordProblem(req.body.password);
  if (!token) return res.status(400).json({ message: 'This reset link is invalid or has expired. Please request a new one.' });
  if (weak) return res.status(400).json({ message: weak });

  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const [[u]] = await db.query('SELECT user_id FROM Users WHERE reset_token_hash=? AND reset_expires > NOW()', [hash]);
  if (!u) return res.status(400).json({ message: 'This reset link is invalid or has expired. Please request a new one.' });

  const pw = await bcrypt.hash(req.body.password, 10);
  await db.query(
    'UPDATE Users SET password_hash=?, failed_attempts=0, locked=0, reset_token_hash=NULL, reset_expires=NULL WHERE user_id=?',
    [pw, u.user_id]);
  res.json({ message: 'Password updated' });
}));

module.exports = router;
