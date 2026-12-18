// =========================================================
// ArkilaHub REST API  -  http://localhost:3000/api/v1
// =========================================================
require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors({ exposedHeaders: ['X-New-Token'] }));
// rawBody is kept so the PayMongo webhook signature can be checked; 20 MB allows several vehicle photos
app.use(express.json({ limit: '20mb', verify: (req, res, buf) => { req.rawBody = buf.toString(); } }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));

app.get('/api/v1/health', (req, res) => res.json({ ok: true }));

app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/address', require('./routes/address'));
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/vehicles', require('./routes/vehicles'));
app.use('/api/v1', require('./routes/maintenance'));
app.use('/api/v1/bookings', require('./routes/bookings'));
app.use('/api/v1', require('./routes/payments'));
app.use('/api/v1/webhooks', require('./routes/webhooks'));
app.use('/api/v1/reports', require('./routes/reports'));
app.use('/api/v1/incidents', require('./routes/incidents'));

app.use('/api', (req, res) => res.status(404).json({ message: 'Not found.' }));

// errors: known ones (with a status) show their message; anything else is logged
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That upload is too big.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request could not be read.' });
  if (err.status && err.status < 500) return res.status(err.status).json({ message: err.message });
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server. Please try again.' });
});

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log('ArkilaHub API running on http://localhost:' + port + '/api/v1');
  require('./jobs').startJobs();
});

module.exports = app;
