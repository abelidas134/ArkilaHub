// POST /api/v1/webhooks/paymongo  - PayMongo tells us a payment went through (FR-PAY-03)
// No login: PayMongo signs the request instead, and the signature is checked.
const express = require('express');
const U = require('../lib/util');
const PM = require('../lib/paymongo');

const router = express.Router();

router.post('/paymongo', U.wrap(async (req, res) => {
  if (!process.env.PAYMONGO_WEBHOOK_SECRET) return res.status(503).json({ message: 'Webhook is not set up.' });
  if (!PM.signatureOk(req.headers['paymongo-signature'], req.rawBody)) return res.status(401).json({ message: 'Bad signature.' });

  const evt = req.body && req.body.data && req.body.data.attributes;
  if (evt && evt.type === 'checkout_session.payment.paid') await PM.recordSession(evt.data);
  res.json({ received: true });
}));

module.exports = router;
