// =========================================================
// api.js - every page gets and saves data through this file
//
// Right now USE_MOCK = true (see store.js), so everything runs
// on demo data saved in the browser (localStorage).
// When the back-end is ready, set USE_MOCK = false and each
// function calls the REST endpoint written next to it
// (endpoints come from SRS section 7.3).
// =========================================================

var DB_KEY = 'arkilahub_demo_db_v1';
var FUEL_CHARGE_PER_EIGHTH = 400;   // ₱ per 1/8 tank missing on return
var HOUR = 60 * 60 * 1000;
var DAY = 24 * HOUR;


// ---------------------------------------------------------
// Real back-end call (used when USE_MOCK = false)
// ---------------------------------------------------------
async function request(method, path, body) {
  var user = getCurrentUser();
  var headers = { 'Content-Type': 'application/json' };
  if (user && user.token) {
    headers['Authorization'] = 'Bearer ' + user.token;
  }
  var res;
  try {
    res = await fetch(API + path, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new Error('Cannot reach the ArkilaHub server. Check that the back-end is running.');
  }

  // the server sends a fresh token on every request, so the 30 minute timer restarts (NFR-05)
  // (only if still logged in: a reply that arrives after logging out must not log back in)
  var fresh = res.headers.get('X-New-Token');
  var current = localStorage.getItem('session') ? JSON.parse(localStorage.getItem('session')) : null;
  if (fresh && current && user && current.user_id == user.user_id) {
    current.token = fresh;
    saveSession(current);
  }

  var data = await res.json().catch(function () { return {}; });

  // token expired or missing: back to the log in page
  if (res.status == 401 && user && path.indexOf('/auth/') != 0) {
    localStorage.removeItem('session');
    sessionStorage.setItem('loginNotice', 'Your session ended. Please log in again.');
    window.location.href = 'login.html';
  }
  if (!res.ok) {
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }
  return data;
}

// Fake a short network wait so pages behave like the real thing
function later(value) {
  return new Promise(function (resolve) {
    setTimeout(function () { resolve(JSON.parse(JSON.stringify(value))); }, 120);
  });
}

function fail(message) {
  return new Promise(function (resolve, reject) {
    setTimeout(function () { reject(new Error(message)); }, 120);
  });
}


// ---------------------------------------------------------
// DEMO DATABASE
// ---------------------------------------------------------
function seedDatabase() {
  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var year = now.getFullYear();

  // day offset from today at a given hour -> ISO string
  function at(dayOffset, hour) {
    var d = new Date(today.getTime() + dayOffset * DAY);
    d.setHours(hour || 9, 0, 0, 0);
    return d.toISOString();
  }

  var vehicles = [
    { vehicle_id: 1, plate_no: 'NBC 1234', brand: 'Toyota', model: 'Wigo', type: 'Compact Hatchback', year: 2023, seats: 5, transmission: 'Automatic', fuel_type: 'Gasoline', daily_rate: 1500, security_deposit: 3000, late_fee: 150, km_limit: 150, status: 'Available', photo_url: 'images/cars/car-hatchback.png', rating: 4.9, reviews: 265 },
    { vehicle_id: 2, plate_no: 'NDA 5521', brand: 'Mitsubishi', model: 'Mirage', type: 'Compact Hatchback', year: 2022, seats: 5, transmission: 'Manual', fuel_type: 'Gasoline', daily_rate: 1400, security_deposit: 3000, late_fee: 150, km_limit: 150, status: 'Available', photo_url: 'images/cars/car-hatchback.png', rating: 4.7, reviews: 182 },
    { vehicle_id: 3, plate_no: 'NEF 7781', brand: 'Toyota', model: 'Vios', type: 'Sedan', year: 2023, seats: 5, transmission: 'Automatic', fuel_type: 'Gasoline', daily_rate: 1800, security_deposit: 4000, late_fee: 200, km_limit: 200, status: 'Rented', photo_url: 'images/cars/car-sedan.svg', rating: 4.8, reviews: 311 },
    { vehicle_id: 4, plate_no: 'NGH 3302', brand: 'Honda', model: 'City', type: 'Sedan', year: 2024, seats: 5, transmission: 'Automatic', fuel_type: 'Gasoline', daily_rate: 2000, security_deposit: 4000, late_fee: 200, km_limit: 200, status: 'Available', photo_url: 'images/cars/car-sedan.svg', rating: 4.9, reviews: 148 },
    { vehicle_id: 5, plate_no: 'NIJ 9045', brand: 'Mitsubishi', model: 'Xpander', type: 'MPV', year: 2023, seats: 7, transmission: 'Automatic', fuel_type: 'Gasoline', daily_rate: 2500, security_deposit: 5000, late_fee: 250, km_limit: 200, status: 'Available', photo_url: 'images/cars/car-mpv.svg', rating: 4.8, reviews: 203 },
    { vehicle_id: 6, plate_no: 'NKL 6610', brand: 'Toyota', model: 'Innova', type: 'MPV', year: 2021, seats: 8, transmission: 'Manual', fuel_type: 'Diesel', daily_rate: 2800, security_deposit: 5000, late_fee: 250, km_limit: 250, status: 'Under Maintenance', photo_url: 'images/cars/car-mpv.svg', rating: 4.6, reviews: 97 },
    { vehicle_id: 7, plate_no: 'NMN 2218', brand: 'Toyota', model: 'Hiace', type: 'Van', year: 2022, seats: 12, transmission: 'Manual', fuel_type: 'Diesel', daily_rate: 3500, security_deposit: 7000, late_fee: 350, km_limit: 300, status: 'Available', photo_url: 'images/cars/car-van.svg', rating: 4.7, reviews: 76 },
    { vehicle_id: 8, plate_no: 'NOP 4471', brand: 'Toyota', model: 'Fortuner', type: 'SUV', year: 2024, seats: 7, transmission: 'Automatic', fuel_type: 'Diesel', daily_rate: 3800, security_deposit: 8000, late_fee: 400, km_limit: 250, status: 'Rented', photo_url: 'images/cars/car-suv.svg', rating: 4.9, reviews: 129 },
    { vehicle_id: 9, plate_no: 'NQR 8893', brand: 'Nissan', model: 'Terra', type: 'SUV', year: 2023, seats: 7, transmission: 'Automatic', fuel_type: 'Diesel', daily_rate: 3600, security_deposit: 8000, late_fee: 400, km_limit: 250, status: 'Available', photo_url: 'images/cars/car-suv.svg', rating: 4.8, reviews: 88 },
    { vehicle_id: 10, plate_no: 'NST 1029', brand: 'Hyundai', model: 'Accent', type: 'Sedan', year: 2020, seats: 5, transmission: 'Manual', fuel_type: 'Gasoline', daily_rate: 1700, security_deposit: 4000, late_fee: 200, km_limit: 200, status: 'Unavailable', photo_url: 'images/cars/car-sedan.svg', rating: 4.5, reviews: 54 }
  ];

  var addrQC = { region: 'NCR', province: 'Metro Manila', city: 'Quezon City', barangay: 'Commonwealth', street: '12 Mabuhay St.' };
  var addrCebu = { region: 'Region VII', province: 'Cebu', city: 'Cebu City', barangay: 'Lahug', street: '45 Gorordo Ave.' };

  // NOTE: demo passwords are stored as plain text ONLY in this fake database.
  // The real back-end stores bcrypt hashes (NFR-03).
  var users = [
    { user_id: 1, first_name: 'Juan', last_name: 'Dela Cruz', email: 'juan@example.com', phone: '0917 123 4567', license_no: 'N01-23-456789', license_expiry: at(600).slice(0, 10), address: addrQC, role: 'customer', is_active: true, password: 'password123', failed: 0, created_at: at(-120) },
    { user_id: 2, first_name: 'Maria', last_name: 'Santos', email: 'maria@example.com', phone: '0918 765 4321', license_no: 'N02-19-112233', license_expiry: at(400).slice(0, 10), address: addrCebu, role: 'customer', is_active: true, password: 'password123', failed: 0, created_at: at(-95) },
    { user_id: 3, first_name: 'Paolo', last_name: 'Reyes', email: 'paolo@example.com', phone: '0920 555 0101', license_no: 'N03-20-778899', license_expiry: at(200).slice(0, 10), address: addrQC, role: 'customer', is_active: false, password: 'password123', failed: 0, created_at: at(-60) },
    { user_id: 4, first_name: 'Liza', last_name: 'Fernandez', email: 'liza@example.com', phone: '0927 333 8888', license_no: 'N04-21-445566', license_expiry: at(800).slice(0, 10), address: addrCebu, role: 'customer', is_active: true, password: 'password123', failed: 0, created_at: at(-80) },
    { user_id: 5, first_name: 'Ana', last_name: 'Villanueva', email: 'staff@arkilahub.ph', phone: '0917 000 1111', role: 'staff', is_active: true, password: 'password123', failed: 0, created_at: at(-200) },
    { user_id: 6, first_name: 'Carlo', last_name: 'Mendoza', email: 'carlo.staff@arkilahub.ph', phone: '0917 000 2222', role: 'staff', is_active: true, password: 'password123', failed: 0, created_at: at(-150) },
    { user_id: 7, first_name: 'MJ', last_name: 'Pepito', email: 'admin@arkilahub.ph', phone: '0917 000 0000', role: 'admin', is_active: true, password: 'password123', failed: 0, created_at: at(-365) }
  ];

  var db = {
    year: year,
    seq: { booking: 0, agreement: 0, invoice: 0, receipt: 0, payment: 0, maintenance: 0, incident: 0, user: users.length, vehicle: vehicles.length },
    users: users,
    vehicles: vehicles,
    bookings: [],
    payments: [],
    maintenance: [],
    incidents: []
  };

  function vehicleById(id) {
    return vehicles.filter(function (v) { return v.vehicle_id == id; })[0];
  }

  // Helper to add a booking with its payments
  function addBooking(b) {
    var v = vehicleById(b.vehicle_id);
    db.seq.booking++;
    var booking = {
      booking_id: db.seq.booking,
      ref: 'BK-' + year + '-' + String(db.seq.booking).padStart(5, '0'),
      user_id: b.user_id,
      vehicle_id: b.vehicle_id,
      pickup_location: b.pickup_location || 'ArkilaHub Main Office',
      dropoff_location: b.dropoff_location || 'ArkilaHub Main Office',
      pickup_date: b.pickup,
      return_date: b.ret,
      passengers: b.passengers || 2,
      notes: b.notes || '',
      status: b.status,
      rental_status: b.rental_status || null,
      payment_status: 'Unpaid',
      daily_rate: v.daily_rate,
      days: rentalDays(b.pickup, b.ret),
      total_fee: rentalDays(b.pickup, b.ret) * v.daily_rate,
      deposit: v.security_deposit,
      paid_amount: 0,
      created_at: b.created || new Date(new Date(b.pickup).getTime() - 5 * DAY).toISOString(),
      approved_at: b.status == 'Declined' ? null : (b.approved || new Date(new Date(b.pickup).getTime() - 5 * DAY).toISOString()),
      decline_reason: b.decline_reason || null,
      cancel_reason: b.cancel_reason || null,
      agreement_no: null,
      invoice_no: null,
      pickup_record: null,
      return_record: null,
      charges: null,
      extensions: []
    };
    if (booking.status != 'Declined') {
      db.seq.agreement++;
      booking.agreement_no = 'RA-' + year + '-' + String(db.seq.agreement).padStart(5, '0');
    }
    db.bookings.push(booking);

    if (b.paid) {
      addPayment(booking, 'Rental Fee', booking.total_fee, b.method, b.paidOn || booking.approved_at);
      addPayment(booking, 'Security Deposit', booking.deposit, b.method, b.paidOn || booking.approved_at);
      booking.paid_amount = booking.total_fee + booking.deposit;
      booking.payment_status = 'Paid';
    }
    if (b.pickedUp) {
      booking.pickup_record = { at: b.pickup, fuel: 8, mileage: b.mileageOut || 25400, condition: 'Clean, no scratches. Spare tire and tools complete.', staff: 'Ana Villanueva' };
    }
    if (b.returned) {
      var rec = {
        at: b.returnedAt || b.ret,
        fuel: b.fuelIn == null ? 8 : b.fuelIn,
        mileage: (b.mileageOut || 25400) + (b.km || 320),
        condition: b.returnNote || 'Returned in good condition.',
        damages: b.damages || '',
        damage_cost: b.damage_cost || 0,
        staff: 'Ana Villanueva'
      };
      booking.return_record = rec;
      booking.charges = computeReturnCharges(booking, v, rec);
      db.seq.invoice++;
      booking.invoice_no = 'INV-' + year + '-' + String(db.seq.invoice).padStart(5, '0');
      if (booking.charges.refundable > 0) {
        addPayment(booking, 'Deposit Refund', booking.charges.refundable, 'Cash', rec.at);
      } else if (booking.charges.balance_due > 0) {
        addPayment(booking, 'Balance Payment', booking.charges.balance_due, 'Cash', rec.at);
      }
    }
    return booking;
  }

  function addPayment(booking, type, amount, method, paidOn) {
    db.seq.payment++;
    db.seq.receipt++;
    db.payments.push({
      payment_id: db.seq.payment,
      booking_id: booking.booking_id,
      receipt_no: 'OR-' + year + '-' + String(db.seq.receipt).padStart(5, '0'),
      type: type,
      amount: amount,
      method: method || 'GCash',
      status: 'Paid',
      paid_on: paidOn
    });
  }

  // --- past completed rentals (fill the reports) ---
  var methods = ['GCash', 'Maya', 'Card', 'Cash', 'GCash', 'GCash', 'Maya', 'Card'];
  var past = [
    [1, 1, -88, 3], [2, 4, -82, 2], [4, 7, -76, 2], [1, 3, -70, 4], [2, 5, -63, 3],
    [4, 9, -57, 2], [1, 2, -51, 1], [2, 8, -45, 3], [4, 4, -39, 2], [1, 1, -33, 3],
    [2, 6, -27, 2], [4, 3, -15, 2]
  ];
  past.forEach(function (p, i) {
    addBooking({
      user_id: p[0], vehicle_id: p[1], pickup: at(p[2], 9), ret: at(p[2] + p[3], 9),
      status: 'Completed', rental_status: 'Completed', paid: true, method: methods[i % methods.length],
      pickedUp: true, returned: true, km: 180 + i * 35
    });
  });

  // Maria - Hiace, returned 3 hours late with a scratch
  var hiace = addBooking({
    user_id: 2, vehicle_id: 7, pickup: at(-20, 8), ret: at(-18, 8), status: 'Completed', rental_status: 'Completed',
    paid: true, method: 'Maya', pickedUp: true, returned: true, returnedAt: at(-18, 11), fuelIn: 6, km: 410,
    damages: 'Scratch on rear bumper (about 10 cm)', damage_cost: 2500, returnNote: 'Interior clean. Scratch on rear bumper.'
  });

  // Juan - Honda City, cancelled by the customer
  addBooking({ user_id: 1, vehicle_id: 4, pickup: at(-10, 10), ret: at(-8, 10), status: 'Cancelled', cancel_reason: 'Change of travel plans', created: at(-14, 15) });

  // Maria - Innova, declined (vehicle under maintenance)
  addBooking({ user_id: 2, vehicle_id: 6, pickup: at(3, 9), ret: at(5, 9), status: 'Declined', decline_reason: 'The vehicle is under maintenance on the selected dates.', created: at(-1, 14) });

  // Juan - Vios, ongoing now
  addBooking({ user_id: 1, vehicle_id: 3, pickup: at(-2, 9), ret: at(1, 9), status: 'Ongoing', rental_status: 'Ongoing', paid: true, method: 'GCash', pickedUp: true, mileageOut: 31250 });

  // Liza - Fortuner, should have been returned yesterday (Overdue)
  var fortuner = addBooking({ user_id: 4, vehicle_id: 8, pickup: at(-4, 9), ret: at(-1, 9), status: 'Ongoing', rental_status: 'Ongoing', paid: true, method: 'Card', pickedUp: true, mileageOut: 18740 });

  // Juan - Xpander, approved 3 hours ago, not yet paid
  var nowIso = now.toISOString();
  addBooking({ user_id: 1, vehicle_id: 5, pickup: at(5, 9), ret: at(8, 9), status: 'Approved', rental_status: 'Reserved', created: new Date(now - 3 * HOUR).toISOString(), approved: new Date(now - 3 * HOUR).toISOString(), pickup_location: 'NAIA Terminal 3', dropoff_location: 'NAIA Terminal 3', passengers: 6, notes: 'Need a child car seat if available.' });

  // Maria - Wigo, approved and paid, pickup tomorrow (ready for "Record Pickup")
  addBooking({ user_id: 2, vehicle_id: 1, pickup: at(1, 10), ret: at(3, 10), status: 'Approved', rental_status: 'Reserved', paid: true, method: 'GCash', paidOn: at(-1, 16), created: at(-1, 15), approved: at(-1, 15) });

  // Liza - Xpander, approved and paid, later this month
  addBooking({ user_id: 4, vehicle_id: 5, pickup: at(12, 9), ret: at(14, 9), status: 'Approved', rental_status: 'Reserved', paid: true, method: 'Maya', paidOn: at(-2, 11), created: at(-2, 10), approved: at(-2, 10) });

  // --- maintenance records ---
  var maint = [
    [6, -1, 'Transmission check and clutch replacement', 12500, false],
    [3, -30, 'Change oil and oil filter', 2800, true],
    [7, -17, 'Rear bumper repaint (scratch from rental)', 4200, true],
    [1, -45, 'Tire rotation and wheel alignment', 1800, true],
    [8, -60, 'Preventive maintenance service (10,000 km)', 6500, true],
    [5, -25, 'Aircon cleaning', 2200, true],
    [10, -3, 'Engine overheating - waiting for parts', 9800, false],
    [2, -70, 'Battery replacement', 5400, true]
  ];
  maint.forEach(function (m) {
    db.seq.maintenance++;
    db.maintenance.push({ maintenance_id: db.seq.maintenance, vehicle_id: m[0], service_date: at(m[1], 10), description: m[2], cost: m[3], done: m[4], recorded_by: 'Ana Villanueva' });
  });

  // --- incident reports ---
  db.seq.incident++;
  db.incidents.push({ incident_id: db.seq.incident, vehicle_id: 7, booking_id: hiace.booking_id, incident_date: at(-19, 15), description: 'Customer reported reversing into a post at a parking lot. Scratch on rear bumper.', estimated_cost: 2500, reported_by: 'Ana Villanueva' });
  db.seq.incident++;
  db.incidents.push({ incident_id: db.seq.incident, vehicle_id: 8, booking_id: fortuner.booking_id, incident_date: at(-2, 13), description: 'Flat tire on SLEX. Customer used the spare tire. Tire needs replacement on return.', estimated_cost: 4800, reported_by: 'Carlo Mendoza' });

  return db;
}

function loadDb() {
  var raw = localStorage.getItem(DB_KEY);
  var db;
  if (raw) {
    db = JSON.parse(raw);
  } else {
    db = seedDatabase();
  }
  runScheduledJobs(db);
  saveDb(db);
  return db;
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

// Start over with fresh demo data
function resetDemoData() {
  localStorage.removeItem(DB_KEY);
}

// The back-end does this every 15 minutes (NFR-08).
// In the demo it runs whenever a page loads.
function runScheduledJobs(db) {
  var now = Date.now();
  db.bookings.forEach(function (b) {
    // cancel approved bookings not paid within 24 hours (FR-BKG-06)
    if (b.status == 'Approved' && b.payment_status == 'Unpaid' && b.approved_at &&
        now - new Date(b.approved_at).getTime() > DAY) {
      b.status = 'Cancelled';
      b.rental_status = null;
      b.cancel_reason = 'Not paid within 24 hours of approval (cancelled automatically).';
    }
    // mark late rentals as Overdue (FR-PAY-08)
    if (b.status == 'Ongoing' && !b.return_record && new Date(b.return_date).getTime() < now) {
      b.rental_status = 'Overdue';
    }
  });
}


// ---------------------------------------------------------
// SMALL LOOKUPS
// ---------------------------------------------------------
function findBy(list, key, value) {
  for (var i = 0; i < list.length; i++) {
    if (list[i][key] == value) return list[i];
  }
  return null;
}

function fullName(u) {
  return u ? (u.first_name + ' ' + u.last_name) : '—';
}

function publicUser(u) {
  var copy = JSON.parse(JSON.stringify(u));
  delete copy.password;
  copy.full_name = fullName(u);
  copy.status = u.locked ? 'Locked' : (u.is_active ? 'Active' : 'Deactivated');
  return copy;
}

// Booking + its vehicle + its customer (for showing on screens)
function withDetails(db, b) {
  var copy = JSON.parse(JSON.stringify(b));
  copy.vehicle = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
  var u = findBy(db.users, 'user_id', b.user_id);
  copy.customer = u ? publicUser(u) : null;
  copy.amount_due = Math.max(0, b.total_fee + b.deposit - b.paid_amount);
  copy.pay_deadline = (b.status == 'Approved' && b.payment_status == 'Unpaid' && b.approved_at)
    ? new Date(new Date(b.approved_at).getTime() + DAY).toISOString() : null;
  copy.payments = db.payments.filter(function (p) { return p.booking_id == b.booking_id; });
  return copy;
}

function nextNo(db, key, prefix) {
  db.seq[key]++;
  return prefix + '-' + db.year + '-' + String(db.seq[key]).padStart(5, '0');
}

// Is the vehicle free between two dates? (FR-BKG-03)
function vehicleConflict(db, vehicleId, from, to, ignoreBookingId) {
  var v = findBy(db.vehicles, 'vehicle_id', vehicleId);
  if (!v) return 'Vehicle not found.';
  if (v.status == 'Under Maintenance') return 'The vehicle is under maintenance on the selected dates.';
  if (v.status == 'Unavailable') return 'The vehicle is not available for booking right now.';

  var a = new Date(from).getTime();
  var z = new Date(to).getTime();
  for (var i = 0; i < db.bookings.length; i++) {
    var b = db.bookings[i];
    if (b.vehicle_id != vehicleId || b.booking_id == ignoreBookingId) continue;
    if (b.status != 'Approved' && b.status != 'Ongoing') continue;
    var bEnd = new Date(b.return_date).getTime();
    if (b.status == 'Ongoing' && !b.return_record) bEnd = Math.max(bEnd, Date.now());
    if (new Date(b.pickup_date).getTime() < z && a < bEnd) {
      return 'The vehicle is already booked from ' + fmtDateTime(b.pickup_date) + ' to ' + fmtDateTime(b.return_date) + '.';
    }
  }
  return null;
}

// Late, fuel and damage charges on return (FR-PAY-07)
// Shared by the demo database and the Record Return screen preview.
// Any rental fee not paid yet is also taken from the deposit.
function computeReturnCharges(booking, vehicle, rec) {
  var lateMs = new Date(rec.at) - new Date(booking.return_date);
  var lateHours = lateMs > 15 * 60 * 1000 ? Math.ceil(lateMs / HOUR) : 0;   // 15 minute grace period
  var pickupFuel = booking.pickup_record ? Number(booking.pickup_record.fuel) : 8;
  var missingFuel = Math.max(0, pickupFuel - Number(rec.fuel || 0));

  var late = lateHours * vehicle.late_fee;
  var fuel = missingFuel * FUEL_CHARGE_PER_EIGHTH;
  var damage = Number(rec.damage_cost || 0);
  var total = late + fuel + damage;
  var feePaid = (booking.payments || []).reduce(function (s, p) {
    return s + (p.status == 'Paid' && (p.type == 'Rental Fee' || p.type == 'Extension Fee') ? p.amount : 0);
  }, 0);
  var unpaid = booking.payments ? Math.max(0, booking.total_fee - feePaid) : 0;
  var left = booking.deposit - total - unpaid;

  return {
    late_hours: lateHours,
    late_fee: late,
    missing_fuel: missingFuel,
    fuel_charge: fuel,
    damage_charge: damage,
    total_charges: total,
    unpaid_fee: unpaid,
    refundable: left > 0 ? left : 0,
    balance_due: left < 0 ? -left : 0
  };
}


// =========================================================
// ACCOUNTS
// =========================================================

// POST /auth/login  (FR-ACC-02)
function apiLogin(email, password) {
  if (!USE_MOCK) return request('POST', '/auth/login', { email: email, password: password });

  var db = loadDb();
  var u = findBy(db.users, 'email', email.toLowerCase());
  if (!u) return fail('Invalid email or password.');
  if (u.locked) return fail('This account is locked after 5 failed attempts. Reset your password to unlock it.');
  if (!u.is_active) return fail('This account is deactivated. Please contact ArkilaHub.');

  if (u.password !== password) {
    u.failed = (u.failed || 0) + 1;
    if (u.failed >= 5) u.locked = true;   // NFR-05
    saveDb(db);
    var left = 5 - u.failed;
    return fail(left > 0 ? 'Invalid email or password. ' + left + ' attempt(s) left.' : 'Too many failed attempts. Your account is now locked.');
  }
  u.failed = 0;
  saveDb(db);
  return later({ user_id: u.user_id, full_name: fullName(u), email: u.email, role: u.role, token: 'demo-token' });
}

// POST /auth/register  (FR-ACC-01)
function apiRegister(data) {
  if (!USE_MOCK) return request('POST', '/auth/register', data);

  var db = loadDb();
  if (findBy(db.users, 'email', data.email.toLowerCase())) {
    return fail('This email is already registered.');
  }
  db.seq.user++;
  db.users.push({
    user_id: db.seq.user,
    first_name: data.first_name,
    last_name: data.last_name,
    email: data.email.toLowerCase(),
    phone: data.phone,
    license_no: data.license_no,
    license_expiry: data.license_expiry,
    address: { region: data.region, province: data.province, city: data.city, barangay: data.barangay, street: data.street },
    role: 'customer',
    is_active: true,
    password: data.password,
    failed: 0,
    created_at: new Date().toISOString()
  });
  saveDb(db);
  return later({ message: 'Account created' });
}

// POST /auth/forgot-password  (FR-ACC-07) - always the same neutral answer
function apiForgotPassword(email) {
  if (!USE_MOCK) return request('POST', '/auth/forgot-password', { email: email });
  return later({ message: 'If this email is registered, a reset link has been sent. The link expires in 15 minutes.' });
}

// POST /auth/reset-password
function apiResetPassword(token, email, password) {
  if (!USE_MOCK) return request('POST', '/auth/reset-password', { token: token, password: password });

  var db = loadDb();
  var u = findBy(db.users, 'email', (email || '').toLowerCase());
  if (u) {
    u.password = password;
    u.failed = 0;
    u.locked = false;
    saveDb(db);
  }
  return later({ message: 'Password updated' });
}

// GET /users/{id}
function apiGetProfile(userId) {
  if (!USE_MOCK) return request('GET', '/users/' + userId);
  var db = loadDb();
  return later(publicUser(findBy(db.users, 'user_id', userId)));
}

// PATCH /users/{id}  (FR-ACC-05)
function apiUpdateProfile(userId, changes) {
  if (!USE_MOCK) return request('PATCH', '/users/' + userId, changes);

  var db = loadDb();
  var u = findBy(db.users, 'user_id', userId);
  if (changes.email && changes.email.toLowerCase() != u.email) {
    var other = findBy(db.users, 'email', changes.email.toLowerCase());
    if (other) return fail('This email is already used by another account.');
    changes.email = changes.email.toLowerCase();
  }
  Object.keys(changes).forEach(function (k) { u[k] = changes[k]; });
  saveDb(db);
  return later(publicUser(u));
}

function apiChangePassword(userId, current, next) {
  if (!USE_MOCK) return request('PATCH', '/users/' + userId + '/password', { current: current, password: next });
  var db = loadDb();
  var u = findBy(db.users, 'user_id', userId);
  if (u.password !== current) return fail('Your current password is incorrect.');
  u.password = next;
  saveDb(db);
  return later({ message: 'Password changed' });
}

// GET /users?role=  (FR-ACC-04)
function apiGetUsers(role) {
  if (!USE_MOCK) return request('GET', '/users?role=' + role);
  var db = loadDb();
  var list = db.users.filter(function (u) { return u.role == role; }).map(function (u) {
    var pu = publicUser(u);
    pu.bookings = db.bookings.filter(function (b) { return b.user_id == u.user_id; }).length;
    return pu;
  });
  return later(list);
}

// POST /users/staff  (FR-ACC-04)
function apiCreateStaff(data) {
  if (!USE_MOCK) return request('POST', '/users/staff', data);
  var db = loadDb();
  if (findBy(db.users, 'email', data.email.toLowerCase())) return fail('This email is already registered.');
  var temp = 'Temp' + Math.floor(1000 + Math.random() * 9000) + '!';
  db.seq.user++;
  db.users.push({
    user_id: db.seq.user, first_name: data.first_name, last_name: data.last_name,
    email: data.email.toLowerCase(), phone: data.phone, role: 'staff', is_active: true,
    password: temp, failed: 0, created_at: new Date().toISOString()
  });
  saveDb(db);
  return later({ temp_password: temp });
}

// PATCH /users/{id}  -> { is_active }  (FR-ACC-04)
function apiSetUserActive(userId, active) {
  if (!USE_MOCK) return request('PATCH', '/users/' + userId, { is_active: active });
  var db = loadDb();
  var u = findBy(db.users, 'user_id', userId);
  u.is_active = active;
  if (active) { u.locked = false; u.failed = 0; }
  saveDb(db);
  return later(publicUser(u));
}

// PATCH /users/{id}  -> { reset_password: true }  (FR-ACC-04)
function apiAdminResetPassword(userId) {
  if (!USE_MOCK) return request('PATCH', '/users/' + userId, { reset_password: true });
  var db = loadDb();
  var u = findBy(db.users, 'user_id', userId);
  var temp = 'Temp' + Math.floor(1000 + Math.random() * 9000) + '!';
  u.password = temp;
  u.locked = false;
  u.failed = 0;
  saveDb(db);
  return later({ temp_password: temp });
}

// Address dropdowns (FR-ACC-01). The back-end gets these from the
// PSGC API and keeps a copy; the front end never calls PSGC directly.
// GET /address/{level}?parent=
var PSGC_SAMPLE = {
  'NCR': { 'Metro Manila': { 'Quezon City': ['Bagong Silangan', 'Batasan Hills', 'Commonwealth', 'Holy Spirit', 'Payatas'], 'Manila': ['Ermita', 'Malate', 'Paco', 'Sampaloc', 'Tondo'], 'Makati City': ['Bel-Air', 'Poblacion', 'San Lorenzo', 'Urdaneta'], 'Pasig City': ['Kapitolyo', 'Ortigas', 'San Antonio', 'Ugong'] } },
  'Region IV-A': { 'Laguna': { 'Santa Rosa': ['Balibago', 'Don Jose', 'Tagapo'], 'Calamba': ['Parian', 'Real', 'Turbina'] }, 'Cavite': { 'Bacoor': ['Molino I', 'Talaba I', 'Habay I'], 'Dasmariñas': ['Burol', 'Paliparan I', 'Salitran I'] } },
  'Region VII': { 'Cebu': { 'Cebu City': ['Guadalupe', 'Lahug', 'Mabolo', 'Talamban'], 'Mandaue City': ['Banilad', 'Subangdaku', 'Tipolo'], 'Lapu-Lapu City': ['Mactan', 'Pusok', 'Gun-ob'] } },
  'Region XI': { 'Davao del Sur': { 'Davao City': ['Buhangin', 'Matina', 'Poblacion', 'Talomo'] } }
};

function apiGetAddressOptions(level, region, province, city) {
  if (!USE_MOCK) {
    var q = new URLSearchParams();
    if (region) q.set('region', region);
    if (province) q.set('province', province);
    if (city) q.set('city', city);
    return request('GET', '/address/' + level + '?' + q.toString());
  }
  var list;
  if (level == 'region') list = Object.keys(PSGC_SAMPLE);
  if (level == 'province') list = Object.keys(PSGC_SAMPLE[region] || {});
  if (level == 'city') list = Object.keys((PSGC_SAMPLE[region] || {})[province] || {});
  if (level == 'barangay') list = (((PSGC_SAMPLE[region] || {})[province] || {})[city] || []);
  return later(list || []);
}


// =========================================================
// FLEET
// =========================================================

// GET /vehicles  (FR-BKG-01, FR-FLT-05)
// filters: { search, type, seats, transmission, maxPrice, status, from, to }
function apiGetVehicles(filters) {
  filters = filters || {};
  if (!USE_MOCK) return request('GET', '/vehicles?' + new URLSearchParams(filters).toString());

  var db = loadDb();
  var list = db.vehicles.slice();

  if (filters.type) list = list.filter(function (v) { return v.type == filters.type; });
  if (filters.transmission) list = list.filter(function (v) { return v.transmission == filters.transmission; });
  if (filters.seats) list = list.filter(function (v) { return v.seats >= Number(filters.seats); });
  if (filters.maxPrice) list = list.filter(function (v) { return v.daily_rate <= Number(filters.maxPrice); });
  if (filters.status) list = list.filter(function (v) { return v.status == filters.status; });
  if (filters.search) {
    var q = filters.search.toLowerCase();
    list = list.filter(function (v) {
      return (v.brand + ' ' + v.model + ' ' + v.type + ' ' + v.plate_no + ' ' + v.transmission).toLowerCase().indexOf(q) != -1;
    });
  }

  // availability for the chosen dates
  list = list.map(function (v) {
    var copy = JSON.parse(JSON.stringify(v));
    if (filters.from && filters.to) {
      copy.conflict = vehicleConflict(db, v.vehicle_id, filters.from, filters.to);
      copy.free_on_dates = !copy.conflict;
    }
    var active = db.bookings.filter(function (b) {
      return b.vehicle_id == v.vehicle_id && (b.status == 'Approved' || b.status == 'Ongoing');
    });
    copy.active_bookings = active.length;
    var current = active.filter(function (b) { return b.status == 'Ongoing'; })[0];
    copy.current_booking = current ? current.ref : null;
    var next = active.filter(function (b) { return b.status == 'Approved'; })
      .sort(function (a, b) { return new Date(a.pickup_date) - new Date(b.pickup_date); })[0];
    copy.next_booking = next ? { ref: next.ref, pickup_date: next.pickup_date } : null;
    return copy;
  });

  return later(list);
}

// GET /vehicles/{id}
function apiGetVehicle(id) {
  if (!USE_MOCK) return request('GET', '/vehicles/' + id);
  var db = loadDb();
  var v = findBy(db.vehicles, 'vehicle_id', id);
  if (!v) return fail('Vehicle not found.');
  return later(v);
}

// POST /vehicles  or  PATCH /vehicles/{id}  (FR-FLT-01, FR-FLT-02)
function apiSaveVehicle(data) {
  if (!USE_MOCK) {
    return data.vehicle_id ? request('PATCH', '/vehicles/' + data.vehicle_id, data) : request('POST', '/vehicles', data);
  }
  var db = loadDb();
  var samePlate = db.vehicles.filter(function (v) {
    return v.plate_no.toUpperCase() == data.plate_no.toUpperCase() && v.vehicle_id != data.vehicle_id;
  });
  if (samePlate.length) return fail('Another vehicle already uses plate number ' + data.plate_no + '.');

  // demo mode keeps uploaded pictures as data URLs
  if (Array.isArray(data.photos) && data.photos.length) {
    data.photo_url = data.photos[0];
  }

  var v;
  if (data.vehicle_id) {
    v = findBy(db.vehicles, 'vehicle_id', data.vehicle_id);
    Object.keys(data).forEach(function (k) { v[k] = data[k]; });
  } else {
    db.seq.vehicle++;
    v = data;
    v.vehicle_id = db.seq.vehicle;
    v.rating = null;
    v.reviews = 0;
    db.vehicles.push(v);
  }
  saveDb(db);
  return later(v);
}

// DELETE /vehicles/{id}  - blocked if it has an ongoing or upcoming booking
function apiDeleteVehicle(id) {
  if (!USE_MOCK) return request('DELETE', '/vehicles/' + id);
  var db = loadDb();
  var busy = db.bookings.filter(function (b) {
    return b.vehicle_id == id && (b.status == 'Approved' || b.status == 'Ongoing');
  });
  if (busy.length) return fail('Cannot remove: this vehicle has an ongoing or upcoming booking (' + busy[0].ref + ').');
  db.vehicles = db.vehicles.filter(function (v) { return v.vehicle_id != id; });
  saveDb(db);
  return later({ message: 'Vehicle removed' });
}

// GET /vehicles/maintenance
function apiGetMaintenance() {
  if (!USE_MOCK) return request('GET', '/maintenance');
  var db = loadDb();
  var list = db.maintenance.map(function (m) {
    var copy = JSON.parse(JSON.stringify(m));
    copy.vehicle = findBy(db.vehicles, 'vehicle_id', m.vehicle_id);
    return copy;
  }).sort(function (a, b) { return new Date(b.service_date) - new Date(a.service_date); });
  return later(list);
}

// POST /vehicles/{id}/maintenance  (FR-FLT-04)
function apiAddMaintenance(vehicleId, entry) {
  if (!USE_MOCK) return request('POST', '/vehicles/' + vehicleId + '/maintenance', entry);
  var db = loadDb();
  var v = findBy(db.vehicles, 'vehicle_id', vehicleId);
  db.seq.maintenance++;
  db.maintenance.push({
    maintenance_id: db.seq.maintenance,
    vehicle_id: Number(vehicleId),
    service_date: entry.service_date,
    description: entry.description,
    cost: Number(entry.cost),
    done: !entry.mark_under_maintenance,
    recorded_by: entry.recorded_by
  });
  if (entry.mark_under_maintenance && v.status != 'Rented') v.status = 'Under Maintenance';
  saveDb(db);
  return later({ message: 'Saved' });
}

// PATCH /maintenance/{id}  -> done; vehicle back to Available
function apiCompleteMaintenance(id) {
  if (!USE_MOCK) return request('PATCH', '/maintenance/' + id, { done: true });
  var db = loadDb();
  var m = findBy(db.maintenance, 'maintenance_id', id);
  m.done = true;
  var stillOpen = db.maintenance.filter(function (x) { return x.vehicle_id == m.vehicle_id && !x.done; });
  var v = findBy(db.vehicles, 'vehicle_id', m.vehicle_id);
  if (!stillOpen.length && v.status == 'Under Maintenance') v.status = 'Available';
  saveDb(db);
  return later({ message: 'Done' });
}


// =========================================================
// BOOKINGS
// =========================================================

// GET /bookings  (own for customers, all for staff/admin)
function apiGetBookings(opts) {
  opts = opts || {};
  if (!USE_MOCK) return request('GET', '/bookings?' + new URLSearchParams(opts).toString());
  var db = loadDb();
  var list = db.bookings;
  if (opts.userId) list = list.filter(function (b) { return b.user_id == opts.userId; });
  list = list.map(function (b) { return withDetails(db, b); })
    .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
  return later(list);
}

// GET /bookings/{id}
function apiGetBooking(id) {
  if (!USE_MOCK) return request('GET', '/bookings/' + id);
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  if (!b) return fail('Booking not found.');
  return later(withDetails(db, b));
}

// POST /bookings  (FR-BKG-02 to FR-BKG-04)
function apiCreateBooking(data) {
  if (!USE_MOCK) return request('POST', '/bookings', data);

  var db = loadDb();
  var v = findBy(db.vehicles, 'vehicle_id', data.vehicle_id);
  var pickup = new Date(data.pickup_date);
  var ret = new Date(data.return_date);

  if (pickup.getTime() < Date.now() - 60 * 1000) return fail('The pick-up date and time cannot be in the past.');
  if (ret <= pickup) return fail('The return date and time must be after the pick-up.');
  if (Number(data.passengers) > v.seats) return fail('This vehicle only seats ' + v.seats + ' people.');

  var conflict = vehicleConflict(db, v.vehicle_id, data.pickup_date, data.return_date);
  var days = rentalDays(data.pickup_date, data.return_date);
  var nowIso = new Date().toISOString();

  db.seq.booking++;
  var b = {
    booking_id: db.seq.booking,
    ref: 'BK-' + db.year + '-' + String(db.seq.booking).padStart(5, '0'),
    user_id: data.user_id,
    vehicle_id: v.vehicle_id,
    pickup_location: data.pickup_location,
    dropoff_location: data.dropoff_location,
    pickup_date: pickup.toISOString(),
    return_date: ret.toISOString(),
    passengers: Number(data.passengers),
    notes: data.notes || '',
    driver: { full_name: data.full_name, phone: data.phone, address: data.address, license_no: data.license_no, license_expiry: data.license_expiry },
    status: conflict ? 'Declined' : 'Approved',
    rental_status: conflict ? null : 'Reserved',
    payment_status: 'Unpaid',
    daily_rate: v.daily_rate,
    days: days,
    total_fee: days * v.daily_rate,
    deposit: v.security_deposit,
    paid_amount: 0,
    created_at: nowIso,
    approved_at: conflict ? null : nowIso,
    decline_reason: conflict,
    cancel_reason: null,
    agreement_no: conflict ? null : nextNo(db, 'agreement', 'RA'),
    invoice_no: null,
    pickup_record: null,
    return_record: null,
    charges: null,
    extensions: []
  };
  db.bookings.push(b);
  saveDb(db);
  return later(withDetails(db, b));
}

// PATCH /bookings/{id}/cancel  (FR-BKG-06, FR-BKG-08)
function apiCancelBooking(id, reason, byStaff) {
  if (!USE_MOCK) return request('PATCH', '/bookings/' + id + '/cancel', { reason: reason });
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  if (b.status != 'Approved') return fail('Only approved bookings that have not started can be cancelled.');
  if (!byStaff && new Date(b.pickup_date).getTime() <= Date.now()) return fail('Bookings can only be cancelled before the pick-up date.');
  b.status = 'Cancelled';
  b.rental_status = null;
  b.cancel_reason = reason || (byStaff ? 'Cancelled by staff' : 'Cancelled by customer');
  var v = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
  if (v.status == 'Reserved') v.status = 'Available';
  saveDb(db);
  return later(withDetails(db, b));
}

// POST /bookings/{id}/extensions  (FR-BKG-07)
function apiRequestExtension(id, newReturn) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/extensions', { return_date: newReturn });
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  var newDate = new Date(newReturn);
  if (newDate <= new Date(b.return_date)) return fail('The new return date must be after the current return date.');

  var conflict = vehicleConflict(db, b.vehicle_id, b.return_date, newDate.toISOString(), b.booking_id);
  var ext = { requested_at: new Date().toISOString(), old_return: b.return_date, new_return: newDate.toISOString() };

  if (conflict) {
    ext.status = 'Declined';
    ext.reason = conflict;
  } else {
    var newDays = rentalDays(b.pickup_date, newDate);
    ext.status = 'Approved';
    ext.extra_fee = (newDays - b.days) * b.daily_rate;
    b.days = newDays;
    b.total_fee = newDays * b.daily_rate;
    b.return_date = newDate.toISOString();
    if (ext.extra_fee > 0 && b.payment_status == 'Paid') b.payment_status = 'Unpaid';
    if (b.rental_status == 'Overdue' && newDate.getTime() > Date.now()) b.rental_status = 'Ongoing';
  }
  b.extensions.push(ext);
  saveDb(db);
  return later({ extension: ext, booking: withDetails(db, b) });
}


// =========================================================
// PAYMENTS AND RENTALS
// =========================================================

// POST /bookings/{id}/payments  -> PayMongo checkout (FR-PAY-03)
// In the demo, simulateFail = true acts like a failed payment.
function apiPayOnline(id, method, simulateFail) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/payments', { method: method });
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  if (b.status != 'Approved' && b.status != 'Ongoing') return fail('This booking cannot be paid.');

  var due = b.total_fee + b.deposit - b.paid_amount;
  if (due <= 0) return fail('This booking is already fully paid.');

  if (simulateFail) {
    db.seq.payment++;
    db.payments.push({ payment_id: db.seq.payment, booking_id: b.booking_id, receipt_no: null, type: 'Online Payment', amount: due, method: method, status: 'Failed', paid_on: new Date().toISOString() });
    saveDb(db);
    return fail('The payment did not go through. No money was taken. Please try again.');
  }

  var nowIso = new Date().toISOString();
  var created = [];
  function add(type, amount) {
    db.seq.payment++;
    var p = { payment_id: db.seq.payment, booking_id: b.booking_id, receipt_no: nextNo(db, 'receipt', 'OR'), type: type, amount: amount, method: method, status: 'Paid', paid_on: nowIso };
    db.payments.push(p);
    created.push(p);
  }
  if (b.paid_amount == 0) {
    add('Rental Fee', b.total_fee);
    add('Security Deposit', b.deposit);
  } else {
    add('Extension Fee', due);
  }
  b.paid_amount += due;
  b.payment_status = 'Paid';
  var v = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
  if (b.status == 'Approved' && v.status == 'Available') v.status = 'Reserved';
  saveDb(db);
  return later({ booking: withDetails(db, b), payments: created });
}

// POST /bookings/{id}/payments  (cash, recorded by staff - FR-PAY-04)
function apiRecordCashPayment(id, type, amount, staffName) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/payments', { method: 'Cash', type: type, amount: amount });
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  db.seq.payment++;
  var p = { payment_id: db.seq.payment, booking_id: b.booking_id, receipt_no: nextNo(db, 'receipt', 'OR'), type: type, amount: Number(amount), method: 'Cash', status: 'Paid', paid_on: new Date().toISOString(), recorded_by: staffName };
  db.payments.push(p);
  b.paid_amount += Number(amount);
  if (b.paid_amount >= b.total_fee + b.deposit) b.payment_status = 'Paid';
  var v = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
  if (b.payment_status == 'Paid' && b.status == 'Approved' && v.status == 'Available') v.status = 'Reserved';
  saveDb(db);
  return later(p);
}

function mockDepositPaid(db, b) {
  var sum = 0;
  db.payments.forEach(function (p) {
    if (p.booking_id == b.booking_id && p.status == 'Paid' && p.type == 'Security Deposit') sum += p.amount;
  });
  return sum >= b.deposit;
}

// POST /bookings/{id}/pickup  (FR-PAY-05)
function apiRecordPickup(id, rec) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/pickup', rec);
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  if (b.status != 'Approved') return fail('Pick-up can only be recorded for an approved booking.');
  if (!mockDepositPaid(db, b)) return fail('The security deposit is not paid yet. Record the payment first.');
  b.pickup_record = rec;
  b.status = 'Ongoing';
  b.rental_status = 'Ongoing';
  findBy(db.vehicles, 'vehicle_id', b.vehicle_id).status = 'Rented';
  saveDb(db);
  return later(withDetails(db, b));
}

// POST /bookings/{id}/return  (FR-PAY-06, FR-PAY-07, FR-PAY-09)
function apiRecordReturn(id, rec) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/return', rec);
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  if (b.status != 'Ongoing') return fail('Only ongoing rentals can be returned.');
  var v = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
  b.return_record = rec;
  b.charges = computeReturnCharges(withDetails(db, b), v, rec);
  b.rental_status = 'Returned';
  b.invoice_no = nextNo(db, 'invoice', 'INV');
  v.status = rec.needs_maintenance ? 'Under Maintenance' : 'Available';
  saveDb(db);
  return later(withDetails(db, b));
}

// Record the deposit refund or the balance payment, then close the rental
function apiSettleReturn(id, method, staffName) {
  if (!USE_MOCK) return request('POST', '/bookings/' + id + '/settle', { method: method });
  var db = loadDb();
  var b = findBy(db.bookings, 'booking_id', id);
  var c = b.charges;
  var nowIso = new Date().toISOString();
  if (c.refundable > 0 || c.balance_due > 0) {
    db.seq.payment++;
    db.payments.push({
      payment_id: db.seq.payment, booking_id: b.booking_id, receipt_no: nextNo(db, 'receipt', 'OR'),
      type: c.refundable > 0 ? 'Deposit Refund' : 'Balance Payment',
      amount: c.refundable > 0 ? c.refundable : c.balance_due,
      method: method, status: 'Paid', paid_on: nowIso, recorded_by: staffName
    });
  }
  b.status = 'Completed';
  b.rental_status = 'Completed';
  b.payment_status = 'Paid';
  saveDb(db);
  return later(withDetails(db, b));
}

// GET /payments  (FR-PAY-10)
function apiGetPayments(opts) {
  opts = opts || {};
  if (!USE_MOCK) return request('GET', '/payments?' + new URLSearchParams(opts).toString());
  var db = loadDb();
  var list = db.payments.map(function (p) {
    var copy = JSON.parse(JSON.stringify(p));
    var b = findBy(db.bookings, 'booking_id', p.booking_id);
    copy.booking_ref = b.ref;
    copy.user_id = b.user_id;
    copy.customer = fullName(findBy(db.users, 'user_id', b.user_id));
    var v = findBy(db.vehicles, 'vehicle_id', b.vehicle_id);
    copy.vehicle = v ? v.brand + ' ' + v.model : '';
    return copy;
  });
  if (opts.userId) list = list.filter(function (p) { return p.user_id == opts.userId; });
  list.sort(function (a, b) { return new Date(b.paid_on) - new Date(a.paid_on); });
  return later(list);
}

// GET /users/{id}/rentals  (FR-ACC-06)
function apiGetRentalHistory(userId) {
  if (!USE_MOCK) return request('GET', '/users/' + userId + '/rentals');
  return apiGetBookings({ userId: userId });
}


// =========================================================
// REPORTS
// =========================================================

// GET /reports/dashboard  (FR-RPT-01)
function apiGetDashboard() {
  if (!USE_MOCK) return request('GET', '/reports/dashboard');
  var db = loadDb();
  var bookings = db.bookings.map(function (b) { return withDetails(db, b); });
  var now = Date.now();

  var fleet = {};
  db.vehicles.forEach(function (v) { fleet[v.status] = (fleet[v.status] || 0) + 1; });

  return later({
    total_bookings: db.bookings.length,
    available_vehicles: db.vehicles.filter(function (v) { return v.status == 'Available'; }).length,
    total_vehicles: db.vehicles.length,
    ongoing_rentals: db.bookings.filter(function (b) { return b.status == 'Ongoing' && b.rental_status != 'Overdue'; }).length,
    overdue_rentals: db.bookings.filter(function (b) { return b.rental_status == 'Overdue'; }).length,
    fleet: fleet,
    upcoming_pickups: bookings.filter(function (b) {
      return b.status == 'Approved' && new Date(b.pickup_date).getTime() - now < 3 * DAY;
    }).sort(function (a, b) { return new Date(a.pickup_date) - new Date(b.pickup_date); }),
    due_returns: bookings.filter(function (b) {
      return b.status == 'Ongoing' && new Date(b.return_date).getTime() - now < 2 * DAY;
    }).sort(function (a, b) { return new Date(a.return_date) - new Date(b.return_date); }),
    recent: bookings.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }).slice(0, 6)
  });
}

// GET /reports/sales?from=&to=  (FR-RPT-02)
function apiGetSalesReport(from, to) {
  if (!USE_MOCK) return request('GET', '/reports/sales?from=' + from + '&to=' + to);
  return apiGetPayments().then(function (payments) {
    var a = new Date(from + 'T00:00:00').getTime();
    var z = new Date(to + 'T23:59:59').getTime();
    var rows = payments.filter(function (p) {
      var t = new Date(p.paid_on).getTime();
      return p.status == 'Paid' && t >= a && t <= z;
    });
    var methods = {};
    var collected = 0, refunds = 0, deposits = 0;
    rows.forEach(function (p) {
      var sign = p.type == 'Deposit Refund' ? -1 : 1;
      if (!methods[p.method]) methods[p.method] = { method: p.method, count: 0, amount: 0 };
      methods[p.method].count++;
      methods[p.method].amount += sign * p.amount;
      if (sign < 0) refunds += p.amount; else collected += p.amount;
      if (p.type == 'Security Deposit') deposits += p.amount;
    });
    return {
      from: from, to: to, rows: rows,
      by_method: Object.keys(methods).map(function (k) { return methods[k]; }),
      gross: collected, refunds: refunds, deposits: deposits,
      // revenue = everything collected except the deposit money that was handed back
      net: collected - refunds
    };
  });
}

// GET /reports/maintenance?from=&to=  (FR-RPT-03)
function apiGetMaintenanceReport(from, to) {
  if (!USE_MOCK) return request('GET', '/reports/maintenance?from=' + from + '&to=' + to);
  return apiGetMaintenance().then(function (entries) {
    var a = new Date(from + 'T00:00:00').getTime();
    var z = new Date(to + 'T23:59:59').getTime();
    var rows = entries.filter(function (m) {
      var t = new Date(m.service_date).getTime();
      return t >= a && t <= z;
    });
    var per = {};
    rows.forEach(function (m) {
      var key = m.vehicle_id;
      if (!per[key]) per[key] = { vehicle: m.vehicle, count: 0, cost: 0 };
      per[key].count++;
      per[key].cost += m.cost;
    });
    var perVehicle = Object.keys(per).map(function (k) { return per[k]; })
      .sort(function (x, y) { return y.cost - x.cost; });
    var total = rows.reduce(function (s, m) { return s + m.cost; }, 0);
    return { from: from, to: to, rows: rows, per_vehicle: perVehicle, total: total };
  });
}

// GET /incidents  (FR-RPT-04)
function apiGetIncidents() {
  if (!USE_MOCK) return request('GET', '/incidents');
  var db = loadDb();
  var list = db.incidents.map(function (i) {
    var copy = JSON.parse(JSON.stringify(i));
    copy.vehicle = findBy(db.vehicles, 'vehicle_id', i.vehicle_id);
    var b = findBy(db.bookings, 'booking_id', i.booking_id);
    copy.booking_ref = b ? b.ref : '—';
    copy.customer = b ? fullName(findBy(db.users, 'user_id', b.user_id)) : '—';
    return copy;
  }).sort(function (a, b) { return new Date(b.incident_date) - new Date(a.incident_date); });
  return later(list);
}

// POST /incidents  (FR-RPT-04)
function apiAddIncident(data) {
  if (!USE_MOCK) return request('POST', '/incidents', data);
  var db = loadDb();
  db.seq.incident++;
  db.incidents.push({
    incident_id: db.seq.incident,
    vehicle_id: Number(data.vehicle_id),
    booking_id: data.booking_id ? Number(data.booking_id) : null,
    incident_date: data.incident_date,
    description: data.description,
    estimated_cost: Number(data.estimated_cost || 0),
    reported_by: data.reported_by
  });
  saveDb(db);
  return later({ message: 'Saved' });
}

// GET /vehicles/{id}/schedule - booked dates, so customers can pick free dates
function apiGetVehicleSchedule(id) {
  if (!USE_MOCK) return request('GET', '/vehicles/' + id + '/schedule');
  var db = loadDb();
  var list = db.bookings.filter(function (b) {
    return b.vehicle_id == id && (b.status == 'Approved' || b.status == 'Ongoing') &&
      new Date(b.return_date).getTime() > Date.now() - DAY;
  }).map(function (b) {
    return { from: b.pickup_date, to: b.return_date, status: b.status };
  }).sort(function (a, b) { return new Date(a.from) - new Date(b.from); });
  return later(list);
}

// POST /bookings/{id}/payments/verify  -> after PayMongo sends the customer back (real back-end only)
function apiVerifyPayment(id, sessionId) {
  if (USE_MOCK) return fail('Nothing to verify in demo mode.');
  return request('POST', '/bookings/' + id + '/payments/verify', { session_id: sessionId });
}

// GET /reports/{sales|maintenance}?from=&to=&format=pdf  (FR-RPT-02, FR-RPT-03)
// Opens the PDF made by the back-end. In demo mode the browser's print / save as PDF is used.
async function apiExportReportPdf(kind, from, to) {
  if (USE_MOCK) {
    window.print();
    return;
  }
  var user = getCurrentUser();
  var res = await fetch(API + '/reports/' + kind + '?from=' + from + '&to=' + to + '&format=pdf', {
    headers: { 'Authorization': 'Bearer ' + user.token }
  });
  if (!res.ok) {
    var data = await res.json().catch(function () { return {}; });
    throw new Error(data.message || 'Could not make the PDF.');
  }
  var blob = await res.blob();
  var link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'ArkilaHub-' + kind + '-report-' + from + '-to-' + to + '.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

// Shrink a chosen photo before sending it (keeps uploads small)
function resizePhoto(file, maxWidth) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, (maxWidth || 900) / img.width);
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(file.type == 'image/png' ? 'image/png' : 'image/jpeg', 0.85));
      };
      img.onerror = function () { reject(new Error('That file is not a picture.')); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
