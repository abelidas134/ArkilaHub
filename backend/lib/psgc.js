// Philippine address lists from the PSGC API (FR-ACC-01)
// The back end calls PSGC (the front end never does), keeps a copy in
// the computer's temp folder, and uses that copy, or a small built-in list,
// when PSGC cannot be reached (NFR-08).
// The copy is kept OUTSIDE the project on purpose: VS Code Live Server reloads
// the page whenever a project file changes, which wiped the sign-up form.
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.PSGC_API_URL || 'https://psgc.gitlab.io/api';
const CACHE_FILE = path.join(os.tmpdir(), 'arkilahub-psgc-cache.json');
const TIMEOUT_MS = 8000;

let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { cache = {}; }

function saveCache() {
  try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch (e) { /* not important */ }
}

// GET a PSGC list, remembered for 7 days
async function get(urlPath) {
  const hit = cache[urlPath];
  if (hit && Date.now() - hit.at < 7 * 24 * 3600 * 1000) return hit.data;
  try {
    const r = await fetch(BASE + urlPath, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) throw new Error('PSGC ' + r.status);
    const data = await r.json();
    cache[urlPath] = { at: Date.now(), data };
    saveCache();
    return data;
  } catch (e) {
    if (hit) return hit.data;            // old copy is better than nothing
    throw e;
  }
}

function regionLabel(r) {
  return r.regionName && r.regionName !== r.name ? r.regionName + ' (' + r.name + ')' : r.name;
}
const byName = (a, b) => a.name.localeCompare(b.name);
const find = (list, label, fn) => list.find((x) => (fn ? fn(x) : x.name) === label);

// Regions like NCR have no provinces; we show one stand-in "province" for them
const NO_PROVINCE = (r) => (r.regionName === 'NCR' ? 'Metro Manila' : r.name);

async function regions() {
  return (await get('/regions/')).slice().sort((a, b) => a.code.localeCompare(b.code));
}

async function provincesOf(region) {
  const r = find(await regions(), region, regionLabel);
  if (!r) return [];
  const list = await get('/regions/' + r.code + '/provinces/');
  return list.length ? list.slice().sort(byName) : [{ code: 'region:' + r.code, name: NO_PROVINCE(r) }];
}

async function citiesOf(region, province) {
  const p = find(await provincesOf(region), province);
  if (!p) return [];
  const url = p.code.startsWith('region:')
    ? '/regions/' + p.code.slice(7) + '/cities-municipalities/'
    : '/provinces/' + p.code + '/cities-municipalities/';
  return (await get(url)).slice().sort(byName);
}

async function barangaysOf(region, province, city) {
  const c = find(await citiesOf(region, province), city);
  if (!c) return [];
  return (await get('/cities-municipalities/' + c.code + '/barangays/')).slice().sort(byName);
}

// Built-in list used only when PSGC is down and nothing is cached yet
const FALLBACK = {
  'NCR (National Capital Region)': { 'Metro Manila': { 'Quezon City': ['Bagong Silangan', 'Batasan Hills', 'Commonwealth', 'Holy Spirit', 'Payatas'], 'City of Manila': ['Ermita', 'Malate', 'Paco', 'Sampaloc', 'Tondo'], 'City of Makati': ['Bel-Air', 'Poblacion', 'San Lorenzo', 'Urdaneta'], 'City of Pasig': ['Kapitolyo', 'Oranbo', 'San Antonio', 'Ugong'] } },
  'Region IV-A (CALABARZON)': { 'Laguna': { 'City of Santa Rosa': ['Balibago', 'Don Jose', 'Tagapo'], 'City of Calamba': ['Parian', 'Real', 'Turbina'] }, 'Cavite': { 'City of Bacoor': ['Molino I', 'Talaba I', 'Habay I'], 'City of Dasmariñas': ['Burol', 'Paliparan I', 'Salitran I'] } },
  'Region VII (Central Visayas)': { 'Cebu': { 'City of Cebu': ['Guadalupe', 'Lahug', 'Mabolo', 'Talamban'], 'City of Mandaue': ['Banilad', 'Subangdaku', 'Tipolo'], 'City of Lapu-Lapu': ['Mactan', 'Pusok', 'Gun-ob'] } },
  'Region XI (Davao Region)': { 'Davao del Sur': { 'City of Davao': ['Buhangin', 'Matina', 'Poblacion', 'Talomo'] } }
};

function fallback(level, region, province, city) {
  if (level === 'region') return Object.keys(FALLBACK);
  if (level === 'province') return Object.keys(FALLBACK[region] || {});
  if (level === 'city') return Object.keys((FALLBACK[region] || {})[province] || {});
  if (level === 'barangay') return ((FALLBACK[region] || {})[province] || {})[city] || [];
  return [];
}

// Names for one dropdown
async function options(level, region, province, city) {
  try {
    if (level === 'region') return (await regions()).map(regionLabel);
    if (level === 'province') return (await provincesOf(region)).map((x) => x.name);
    if (level === 'city') return (await citiesOf(region, province)).map((x) => x.name);
    if (level === 'barangay') return (await barangaysOf(region, province, city)).map((x) => x.name);
    return [];
  } catch (e) {
    console.warn('[psgc] using the built-in list:', e.message);
    return fallback(level, region, province, city);
  }
}

module.exports = { options };
