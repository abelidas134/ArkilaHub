// Payments (FR-PAY-03, FR-PAY-04, FR-PAY-10) - mounted at /api/v1
const express = require('express');
const db = require('../db');
const U = require('../lib/util');
const B = require('../lib/bookings');
const PM = require('../lib/paymongo');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// GET /payments  - customers: their own; staff/admin: all
router.get('/payments', authRequired, U.wrap(async (req, res) => {
  let sql = `SELECT p.*, b.booking_id, b.ref AS booking_ref, b.Users_user_id AS user_id,
               u.first_name, u.last_name, v.brand, v.model
             FROM Payments p
             JOIN Agreement a ON a.agreement_id = p.Agreement_agreement_id
             JOIN Bookings b ON b.booking_id = a.Bookings_booking_id
             JOIN Users u ON u.user_id = b.Users_user_id
             JOIN Vehicles v ON v.vehicle_id = b.Vehicles_vehicle_id WHERE 1=1`;
  const args = [];
  if (!U.isStaff(req.user)) { sql += ' AND b.Users_user_id=?'; args.push(req.user.user_id); }
  else if (req.query.userId) { sql += ' AND b.Users_user_id=?'; args.push(Number(req.query.userId)); }
  const [rows] = await db.query(sql + ' ORDER BY p.paid_on DESC, p.payment_id DESC', args);
  res.json(rows.map((p) => Object.assign(B.mapPayment(p), {
    booking_ref: p.booking_ref,
    user_id: p.user_id,
    customer: p.first_name + ' ' + p.last_name,
    vehicle: p.brand + ' ' + p.model
  })));
}));

// POST /bookings/:id/payments
//   customer: { method: 'GCash' | 'Maya' | 'Card' }  -> { checkout_url, session_id }   (FR-PAY-03)
//   staff:    { method: 'Cash', type, amount }        -> the saved payment             (FR-PAY-04)
router.post('/bookings/:id/payments', authRequired, U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  if (!['Approved', 'Ongoing'].includes(row.status) || !row.agreement_id) return res.status(400).json({ message: 'This booking cannot be paid.' });
  const due = Math.max(0, U.money(Number(row.total_fee) + Number(row.deposit) - Number(row.paid_amount)));
  if (due <= 0) return res.status(400).json({ message: 'This booking is already fully paid.' });
  const d = req.body || {};

  // ----- cash, recorded by staff -----
  if (d.method === 'Cash') {
    if (req.user.role !== 'staff') return res.status(403).json({ message: 'Only staff can record cash payments.' });
    if (!['Rental Fee', 'Extension Fee', 'Security Deposit'].includes(d.type)) return res.status(400).json({ message: 'Choose what the payment is for.' });
    const amount = U.money(d.amount);
    if (!(amount > 0)) return res.status(400).json({ message: 'Enter the amount received.' });
    const left = await B.balances(row);
    const max = d.type === 'Security Deposit' ? left.depLeft : left.feeLeft;
    if (amount > max) return res.status(400).json({ message: 'The amount is more than what is left to pay (₱' + max.toFixed(2) + ').' });

    const p = await db.transaction(async (conn) => {
      const saved = await B.addPayment(conn, row.agreement_id, d.type, amount, 'Cash', req.user.full_name);
      await B.afterPayment(row.booking_id, conn);
      return saved;
    });
    return res.status(201).json(p);
  }

  // ----- online, through PayMongo -----
  if (req.user.role !== 'customer') return res.status(403).json({ message: 'Online payment is done by the customer.' });
  if (!PM.METHOD_TYPES[d.method]) return res.status(400).json({ message: 'Choose a payment method.' });
  if (!process.env.PAYMONGO_SECRET_KEY) return res.status(503).json({ message: 'Online payment is not set up yet. Please pay in cash at the office.' });
  res.json(await PM.createCheckout(row, d.method, due));
}));

// POST /bookings/:id/payments/verify  { session_id }
// The pay page calls this when PayMongo sends the customer back. Works on localhost without a webhook.
router.post('/bookings/:id/payments/verify', authRequired, U.wrap(async (req, res) => {
  const row = await B.loadBooking(req, res);
  if (!row) return;
  if (!req.body.session_id) return res.status(400).json({ message: 'Payment session not found.' });
  const session = await PM.getCheckout(req.body.session_id);
  const meta = (session.attributes && session.attributes.metadata) || {};
  if (String(meta.booking_id) !== String(row.booking_id)) return res.status(400).json({ message: 'This payment belongs to another booking.' });

  const payments = await PM.recordSession(session);
  if (!payments || !payments.length) return res.status(400).json({ message: 'The payment was not completed. No money was taken. You can try again.' });
  res.json({ booking: await B.mapBooking(await B.getRow(row.booking_id)), payments });
}));

module.exports = router;
