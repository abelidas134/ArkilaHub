const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');
const L = require('../lib/bookings');

const router = express.Router();
const PAYMONGO = 'https://api.paymongo.com/v1';

// what the Pay Online screen sends  ->  what PayMongo calls it
const METHOD_TYPES = { GCash: 'gcash', Maya: 'paymaya', Card: 'card' };
const METHOD_LABELS = { gcash: 'GCash', paymaya: 'Maya', card: 'Card' };

function fail(res, e) {
  console.error(e);
  res.status(500).json({ message: 'Server error' });
}

function pmAuth() {
  return 'Basic ' + Buffer.from((process.env.PAYMONGO_SECRET_KEY || '') + ':').toString('base64');
}

// Save a paid PayMongo checkout session. Safe to run twice (the webhook and /verify can both arrive).
async function recordSession(session) {
  const attrs = session.attributes || {};
  const bookingId = Number(attrs.metadata && attrs.metadata.booking_id);
  const pay = (attrs.payments || [])[0];
  if (!bookingId || !pay) return null;

  const tag = 'PayMongo ' + pay.id;
  const [[b]] = await db.query('SELECT * FROM bookings WHERE booking_id=?', [bookingId]);
  if (!b) return null;
  const [done] = await db.query('SELECT payment_id FROM payments WHERE booking_id=? AND recorded_by=?', [bookingId, tag]);
  if (!done.length) {
    const type = pay.attributes && pay.attributes.source && pay.attributes.source.type;
    const method = METHOD_LABELS[type] || 'Card';
    const rows = await L.allocate(b, L.money(pay.attributes.amount / 100));
    for (const [t, amt] of rows) await L.addPayment(bookingId, t, amt, method, tag);
    await L.afterPayment(bookingId);
  }
  const [saved] = await db.query('SELECT * FROM payments WHERE booking_id=? AND recorded_by=? ORDER BY payment_id', [bookingId, tag]);
  return saved.map(L.mapPayment);
}

// GET /payments  (FR-PAY-10)  customers: own payments, staff/admin: all
router.get('/payments', authRequired, async (req, res) => {
  try {
    let sql = `SELECT p.*, b.ref booking_ref, b.user_id, u.first_name, u.last_name, v.brand, v.model
               FROM payments p
               JOIN bookings b ON b.booking_id=p.booking_id
               JOIN users u ON u.user_id=b.user_id
               JOIN vehicles v ON v.vehicle_id=b.vehicle_id WHERE 1=1`;
    const args = [];
    if (!L.isStaff(req.user)) { sql += ' AND b.user_id=?'; args.push(req.user.user_id); }
    else if (req.query.userId) { sql += ' AND b.user_id=?'; args.push(Number(req.query.userId)); }
    sql += ' ORDER BY p.paid_on DESC, p.payment_id DESC';
    const [rows] = await db.query(sql, args);
    res.json(rows.map(p => ({
      ...L.mapPayment(p),
      booking_ref: p.booking_ref,
      user_id: p.user_id,
      customer: p.first_name + ' ' + p.last_name,
      vehicle: p.brand + ' ' + p.model
    })));
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/payments
//   { method: 'GCash' | 'Maya' | 'Card' }                      -> customer pays online (FR-PAY-03) -> { checkout_url, session_id }
//   { method: 'Cash', type, amount }                           -> staff records cash (FR-PAY-04)  -> the saved payment
router.post('/bookings/:id/payments', authRequired, async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    if (!['Approved', 'Ongoing'].includes(b.status)) return res.status(400).json({ message: 'This booking cannot be paid.' });
    const due = Math.max(0, L.money(Number(b.total_fee) + Number(b.deposit) - Number(b.paid_amount)));
    if (due <= 0) return res.status(400).json({ message: 'This booking is already fully paid.' });
    const d = req.body;

    // ----- cash, recorded by staff -----
    if (d.method === 'Cash') {
      if (!L.isStaff(req.user)) return res.status(403).json({ message: 'Not allowed.' });
      const types = ['Rental Fee', 'Extension Fee', 'Security Deposit'];
      if (!types.includes(d.type)) return res.status(400).json({ message: 'Choose what the payment is for.' });
      const amount = L.money(d.amount);
      if (!(amount > 0)) return res.status(400).json({ message: 'Enter the amount received.' });
      const left = await L.balances(b);
      const max = d.type === 'Security Deposit' ? left.depLeft : left.feeLeft;
      if (amount > max) return res.status(400).json({ message: 'The amount is more than what is left to pay (' + max.toFixed(2) + ').' });

      const p = await L.addPayment(b.booking_id, d.type, amount, 'Cash', req.user.full_name);
      await L.afterPayment(b.booking_id);
      return res.json(p);
    }

    // ----- online, through PayMongo -----
    if (!METHOD_TYPES[d.method]) return res.status(400).json({ message: 'Choose a payment method.' });
    if (!process.env.PAYMONGO_SECRET_KEY) return res.status(500).json({ message: 'Online payment is not set up yet.' });

    const front = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
    const r = await fetch(PAYMONGO + '/checkout_sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pmAuth() },
      body: JSON.stringify({
        data: {
          attributes: {
            line_items: [{ currency: 'PHP', amount: Math.round(due * 100), name: 'ArkilaHub booking ' + b.ref, quantity: 1 }],
            payment_method_types: [METHOD_TYPES[d.method]],
            description: 'Rental fee and security deposit for ' + b.ref,
            success_url: front + '/pay.html?id=' + b.booking_id + '&paid=1',
            cancel_url: front + '/pay.html?id=' + b.booking_id,
            metadata: { booking_id: String(b.booking_id) }
          }
        }
      })
    });
    const json = await r.json();
    if (!r.ok) {
      console.error('PayMongo error', JSON.stringify(json));
      return res.status(502).json({ message: 'The payment did not go through. No money was taken. Please try again.' });
    }
    res.json({ checkout_url: json.data.attributes.checkout_url, session_id: json.data.id });
  } catch (e) { fail(res, e); }
});

// POST /bookings/:id/payments/verify  body: { session_id }
// pay.html calls this after PayMongo sends the customer back. Works on localhost (no webhook needed).
router.post('/bookings/:id/payments/verify', authRequired, async (req, res) => {
  try {
    const b = await L.loadBooking(req, res);
    if (!b) return;
    if (!req.body.session_id) return res.status(400).json({ message: 'Payment session not found.' });
    const r = await fetch(PAYMONGO + '/checkout_sessions/' + encodeURIComponent(req.body.session_id), { headers: { Authorization: pmAuth() } });
    const json = await r.json();
    if (!r.ok) return res.status(502).json({ message: 'We could not check the payment. Please try again.' });
    const meta = json.data.attributes.metadata || {};
    if (String(meta.booking_id) !== String(b.booking_id)) return res.status(400).json({ message: 'This payment belongs to another booking.' });

    const payments = await recordSession(json.data);
    if (!payments || !payments.length) return res.status(400).json({ message: 'The payment was not completed. No money was taken.' });
    const [[x]] = await db.query('SELECT * FROM bookings WHERE booking_id=?', [b.booking_id]);
    res.json({ booking: await L.mapBooking(x), payments });
  } catch (e) { fail(res, e); }
});

// POST /payments/paymongo/webhook  (no login; PayMongo signs it)
router.post('/payments/paymongo/webhook', async (req, res) => {
  try {
    const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
    if (!secret) return res.status(500).json({ message: 'Webhook is not set up.' });
    const parts = Object.fromEntries(String(req.headers['paymongo-signature'] || '').split(',').map(p => p.split('=')));
    const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + (req.rawBody || '')).digest('hex');
    if (![parts.te, parts.li].includes(expected)) return res.status(401).json({ message: 'Bad signature.' });

    const evt = req.body && req.body.data && req.body.data.attributes;
    if (evt && evt.type === 'checkout_session.payment.paid') await recordSession(evt.data);
    res.json({ received: true });
  } catch (e) { fail(res, e); }
});

module.exports = router;
