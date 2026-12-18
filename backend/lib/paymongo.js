// PayMongo checkout (FR-PAY-03). Keys come only from .env (NFR-03).
const crypto = require('crypto');
const db = require('../db');
const U = require('./util');
const B = require('./bookings');

const BASE = process.env.PAYMONGO_API_URL || 'https://api.paymongo.com/v1';
const TIMEOUT_MS = 10000;   // NFR-02: never wait more than 10 seconds

// what the Pay Online screen sends -> what PayMongo calls it
const METHOD_TYPES = { GCash: 'gcash', Maya: 'paymaya', Card: 'card' };
const METHOD_LABELS = { gcash: 'GCash', paymaya: 'Maya', card: 'Card' };

function auth() {
  return 'Basic ' + Buffer.from((process.env.PAYMONGO_SECRET_KEY || '') + ':').toString('base64');
}

async function call(method, urlPath, body) {
  let r;
  try {
    r = await fetch(BASE + urlPath, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: auth() },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (e) {
    const err = new Error('The payment service did not answer in time. No money was taken. Please try again.');
    err.status = 504;
    throw err;
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('[paymongo]', r.status, JSON.stringify(json));
    const err = new Error('The payment did not go through. No money was taken. Please try again.');
    err.status = 502;
    throw err;
  }
  return json;
}

async function createCheckout(row, method, amount) {
  const front = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
  const json = await call('POST', '/checkout_sessions', {
    data: {
      attributes: {
        line_items: [{ currency: 'PHP', amount: Math.round(amount * 100), name: 'ArkilaHub booking ' + row.ref, quantity: 1 }],
        payment_method_types: [METHOD_TYPES[method]],
        description: 'Rental fee and security deposit for ' + row.ref,
        send_email_receipt: false,
        show_description: true,
        success_url: front + '/pay.html?id=' + row.booking_id + '&paid=1',
        cancel_url: front + '/pay.html?id=' + row.booking_id + '&cancelled=1',
        metadata: { booking_id: String(row.booking_id) }
      }
    }
  });
  return { checkout_url: json.data.attributes.checkout_url, session_id: json.data.id };
}

async function getCheckout(sessionId) {
  const json = await call('GET', '/checkout_sessions/' + encodeURIComponent(sessionId));
  return json.data;
}

// Save the payment of a paid checkout session.
// Safe to run twice: the webhook and the return page can both arrive.
async function recordSession(session) {
  const attrs = (session && session.attributes) || {};
  const bookingId = Number(attrs.metadata && attrs.metadata.booking_id);
  const pay = (attrs.payments || []).find((p) => p.attributes && p.attributes.status === 'paid');
  if (!bookingId || !pay) return null;

  return db.transaction(async (conn) => {
    const row = await B.getRow(bookingId, conn);
    if (!row || !row.agreement_id) return null;
    // lock the agreement so two arrivals can't both record it
    await conn.query('SELECT agreement_id FROM Agreement WHERE agreement_id=? FOR UPDATE', [row.agreement_id]);
    const [done] = await conn.query('SELECT payment_id FROM Payments WHERE paymongo_payment_id=?', [pay.id]);
    if (!done.length) {
      const source = pay.attributes.source || {};
      const method = METHOD_LABELS[source.type] || METHOD_LABELS[pay.attributes.payment_method_type] || 'Card';
      const parts = await B.allocate(row, U.money(pay.attributes.amount / 100), conn);
      for (const [type, amt] of parts) {
        await B.addPayment(conn, row.agreement_id, type, amt, method, 'PayMongo', 'Paid', pay.id);
      }
      await B.afterPayment(bookingId, conn);
    }
    const [saved] = await conn.query(
      `SELECT p.*, a.Bookings_booking_id AS booking_id FROM Payments p
       JOIN Agreement a ON a.agreement_id=p.Agreement_agreement_id WHERE p.paymongo_payment_id=? ORDER BY p.payment_id`, [pay.id]);
    return saved.map(B.mapPayment);
  });
}

// Check the Paymongo-Signature header:  t=<time>,te=<test sig>,li=<live sig>
function signatureOk(header, rawBody) {
  const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map((p) => p.split('=')));
  if (!parts.t) return false;
  const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + (rawBody || '')).digest('hex');
  return [parts.te, parts.li].filter(Boolean).some((sig) =>
    sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}

module.exports = { METHOD_TYPES, createCheckout, getCheckout, recordSession, signatureOk };
