try { require('dotenv').config(); } catch (e) {}
const express = require('express');
const cors = require('cors');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf.toString(); } })); // rawBody is needed to verify the PayMongo webhook

app.get('/api/v1/health', (req, res) => res.json({ ok: true }));

app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/address', require('./routes/address'));
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/vehicles', require('./routes/vehicles'));
app.use('/api/v1/reports', require('./routes/reports'));
app.use('/api/v1', require('./routes/maintenance'));

if (fs.existsSync('./routes/bookings.js')) app.use('/api/v1/bookings', require('./routes/bookings'));
if (fs.existsSync('./routes/payments.js')) app.use('/api/v1', require('./routes/payments'));
if (fs.existsSync('./routes/incidents.js')) app.use('/api/v1/incidents', require('./routes/incidents'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Server error' });
});

app.listen(3000, () => {
  console.log('API running on http://localhost:3000/api/v1');
  require('./jobs').startJobs();
});