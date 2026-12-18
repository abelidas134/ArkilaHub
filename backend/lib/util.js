// Small helpers shared by the routes

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function toIso(x) { return x ? new Date(x).toISOString() : null; }

// round to 2 decimal places (NFR-09: pesos with 2 decimals)
function money(n) { return Math.round(Number(n || 0) * 100) / 100; }

function ymd(d) {
  if (!d) return null;
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

// BK-2026-00005, RA-2026-00005, OR-2026-00012 ...
function refNo(prefix, id, date) {
  return prefix + '-' + new Date(date || Date.now()).getFullYear() + '-' + String(id).padStart(5, '0');
}

function isStaff(user) { return !!user && (user.role === 'staff' || user.role === 'admin'); }

function parseJson(x, fallback) {
  if (!x) return fallback;
  try { return typeof x === 'string' ? JSON.parse(x) : x; } catch (e) { return fallback; }
}

// Input checks
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function validEmail(s) { return EMAIL_RE.test(String(s || '').trim()); }
function validPhone(s) { return /^(09|\+639)\d{9}$/.test(String(s || '').replace(/[\s-]/g, '')); }
// FR-ACC-01: reject a weak password -> at least 8 characters with letters and numbers
function passwordProblem(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must have both letters and numbers.';
  return null;
}
function clean(s, max) { return String(s == null ? '' : s).trim().slice(0, max || 255); }

// Turn a DB row into what the front end shows
function publicUser(u) {
  return {
    user_id: u.user_id,
    first_name: u.first_name,
    last_name: u.last_name,
    full_name: u.full_name || (u.first_name + ' ' + u.last_name),
    email: u.email,
    phone: u.phone,
    license_no: u.license_no,
    license_expiry: ymd(u.license_expiry),
    address: (u.address_region || u.address_city) ? {
      region: u.address_region,
      province: u.address_province,
      city: u.address_city,
      barangay: u.address_barangay,
      street: u.address_street
    } : null,
    role: u.role,
    is_active: !!u.is_active,
    locked: !!u.locked,
    status: u.locked ? 'Locked' : (u.is_active ? 'Active' : 'Deactivated'),
    created_at: toIso(u.created_at)
  };
}

// All photos of a vehicle, cover first (FR-FLT-01)
function photoList(v) {
  const list = parseJson(v.photos, []);
  if (Array.isArray(list) && list.length) return list;
  return v.photo_url ? [v.photo_url] : [];
}

function mapVehicle(v) {
  return {
    vehicle_id: v.vehicle_id,
    plate_no: v.plate_no,
    brand: v.brand,
    model: v.model,
    type: v.type,
    year: v.year,
    seats: v.seats,
    transmission: v.transmission,
    fuel_type: v.fuel_type,
    daily_rate: Number(v.daily_rate),
    security_deposit: Number(v.security_deposit),
    late_fee: Number(v.late_fee),
    km_limit: v.km_limit,
    status: v.status,
    photo_url: v.photo_url,
    photos: photoList(v),
    rating: v.rating != null ? Number(v.rating) : null,
    reviews: v.reviews,
    is_removed: !!v.is_removed
  };
}

// Wrap an async route so errors go to the error handler instead of crashing
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = {
  HOUR, DAY, toIso, money, ymd, refNo, isStaff, parseJson,
  validEmail, validPhone, passwordProblem, clean, publicUser, mapVehicle, wrap
};
