const express = require('express');
const router = express.Router();

const PSGC = {
  'NCR': { 'Metro Manila': { 'Quezon City': ['Bagong Silangan','Batasan Hills','Commonwealth','Holy Spirit','Payatas'], 'Manila': ['Ermita','Malate','Paco','Sampaloc','Tondo'], 'Makati City': ['Bel-Air','Poblacion','San Lorenzo','Urdaneta'], 'Pasig City': ['Kapitolyo','Ortigas','San Antonio','Ugong'] } },
  'Region IV-A': { 'Laguna': { 'Santa Rosa': ['Balibago','Don Jose','Tagapo'], 'Calamba': ['Parian','Real','Turbina'] }, 'Cavite': { 'Bacoor': ['Molino I','Talaba I','Habay I'], 'Dasmariñas': ['Burol','Paliparan I','Salitran I'] } },
  'Region VII': { 'Cebu': { 'Cebu City': ['Guadalupe','Lahug','Mabolo','Talamban'], 'Mandaue City': ['Banilad','Subangdaku','Tipolo'], 'Lapu-Lapu City': ['Mactan','Pusok','Gun-ob'] } },
  'Region XI': { 'Davao del Sur': { 'Davao City': ['Buhangin','Matina','Poblacion','Talomo'] } }
};

router.get('/:level', (req, res) => {
  const { level } = req.params;
  const { region, province, city } = req.query;
  let list = [];
  if (level === 'region') list = Object.keys(PSGC);
  else if (level === 'province') list = Object.keys(PSGC[region] || {});
  else if (level === 'city') list = Object.keys((PSGC[region] || {})[province] || {});
  else if (level === 'barangay') list = (((PSGC[region] || {})[province] || {})[city] || []);
  res.json(list);
});

module.exports = router;