// /api/v1/address/:level?region=&province=&city=   (public: the register page needs it)
const express = require('express');
const psgc = require('../lib/psgc');
const U = require('../lib/util');

const router = express.Router();

router.get('/:level', U.wrap(async (req, res) => {
  const { level } = req.params;
  if (!['region', 'province', 'city', 'barangay'].includes(level)) return res.status(404).json({ message: 'Unknown address level.' });
  const q = req.query;
  res.json(await psgc.options(level, q.region, q.province, q.city));
}));

module.exports = router;
