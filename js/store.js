// =========================================================
// store.js - shared helpers used by every page
//  - who is logged in (session)
//  - money / date formatting
//  - status labels, toast messages, modals
// =========================================================

// Back-end address (used when USE_MOCK is false)
var API = 'http://localhost:3000/api/v1';

// false = api.js calls the real back-end at API (normal use)
// true  = the UI runs on demo data saved in the browser, no back-end needed
var USE_MOCK = false;

// Session ends after 30 minutes without activity (NFR-05)
var SESSION_LIMIT_MS = 30 * 60 * 1000;


// ---------------------------------------------------------
// SESSION
// ---------------------------------------------------------
function getCurrentUser() {
  var session = localStorage.getItem('session');
  if (session == null) {
    return null;
  }

  var data = JSON.parse(session);

  // too long without activity? log out
  var lastActive = Number(localStorage.getItem('lastActive') || 0);
  if (lastActive > 0 && Date.now() - lastActive > SESSION_LIMIT_MS) {
    localStorage.removeItem('session');
    localStorage.removeItem('lastActive');
    sessionStorage.setItem('loginNotice', 'Your session ended after 30 minutes of inactivity. Please log in again.');
    return null;
  }

  return data;
}

function saveSession(user) {
  localStorage.setItem('session', JSON.stringify(user));
  localStorage.setItem('lastActive', String(Date.now()));
}

function logoutUser() {
  localStorage.removeItem('session');
  localStorage.removeItem('lastActive');
  window.location.href = 'login.html';
}

// Remember activity so the 30 minute timer restarts
['click', 'keydown', 'scroll'].forEach(function (evt) {
  window.addEventListener(evt, function () {
    if (localStorage.getItem('session')) {
      localStorage.setItem('lastActive', String(Date.now()));
    }
  }, { passive: true });
});

// The first page each role sees after logging in
function homeFor(role) {
  if (role == 'customer') return 'browse-vehicles.html';
  return 'dashboard.html';
}

// Only let the listed roles open this page (FR-ACC-03)
// Returns the user, or sends them away
function requireRole(roles) {
  var user = getCurrentUser();
  if (user == null) {
    sessionStorage.setItem('afterLogin', window.location.pathname.split('/').pop() + window.location.search);
    window.location.href = 'login.html';
    return null;
  }
  if (roles.indexOf(user.role) == -1) {
    window.location.href = homeFor(user.role);
    return null;
  }
  return user;
}


// ---------------------------------------------------------
// FORMATTING
// ---------------------------------------------------------

// 1500 -> "₱1,500.00"   (NFR-09: peso with 2 decimals)
function peso(amount, noDecimals) {
  var n = Number(amount || 0);
  if (n < 0) return '−' + peso(-n, noDecimals);
  return '₱' + n.toLocaleString('en-PH', {
    minimumFractionDigits: noDecimals ? 0 : 2,
    maximumFractionDigits: noDecimals ? 0 : 2
  });
}

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "Dec 10, 2026"
function fmtDate(value) {
  if (!value) return '—';
  var d = new Date(value);
  return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
}

// "Dec 10, 2026 · 9:00 AM"
function fmtDateTime(value) {
  if (!value) return '—';
  var d = new Date(value);
  var h = d.getHours();
  var m = String(d.getMinutes()).padStart(2, '0');
  var ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h == 0) h = 12;
  return fmtDate(d) + ' · ' + h + ':' + m + ' ' + ampm;
}

// Date -> "2026-12-10T09:00" for <input type="datetime-local">
function toInputDateTime(value) {
  var d = new Date(value);
  var pad = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// Date -> "2026-12-10" for <input type="date">
function toInputDate(value) {
  return toInputDateTime(value).slice(0, 10);
}

// Number of rental days (every started 24 hours counts as a day, minimum 1)
function rentalDays(pickup, dropoff) {
  var ms = new Date(dropoff) - new Date(pickup);
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

// Read ?name=value from the address bar
function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// Make text safe to put inside HTML
function esc(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}


// ---------------------------------------------------------
// STATUS LABELS (same color for the same word on every screen)
// ---------------------------------------------------------
var STATUS_COLORS = {
  // booking
  'Approved': 'blue',
  'Declined': 'red',
  'Cancelled': 'gray',
  'Ongoing': 'green',
  'Completed': 'dark',
  // vehicle
  'Available': 'green',
  'Reserved': 'blue',
  'Rented': 'amber',
  'Under Maintenance': 'red',
  'Unavailable': 'gray',
  // rental
  'Returned': 'dark',
  'Overdue': 'red',
  // payment
  'Paid': 'green',
  'Unpaid': 'amber',
  'Failed': 'red',
  'Refunded': 'gray',
  // accounts
  'Active': 'green',
  'Deactivated': 'gray',
  'Locked': 'red'
};

function statusPill(status) {
  var color = STATUS_COLORS[status] || 'gray';
  return '<span class="status ' + color + '">' + esc(status) + '</span>';
}


// ---------------------------------------------------------
// TOAST + MODAL
// ---------------------------------------------------------
var toastTimer;

function toast(message, type) {
  var el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.className = 'toast show' + (type == 'error' ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    el.className = 'toast' + (type == 'error' ? ' error' : '');
  }, 3200);
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

// Close a modal with its × button, a [data-close] button, or by clicking outside it
document.addEventListener('click', function (e) {
  var closer = e.target.closest('[data-close]');
  if (closer) {
    closer.closest('.modal-backdrop').classList.remove('open');
    return;
  }
  if (e.target.classList.contains('modal-backdrop')) {
    e.target.classList.remove('open');
  }
});

document.addEventListener('keydown', function (e) {
  if (e.key == 'Escape') {
    document.querySelectorAll('.modal-backdrop.open').forEach(function (m) {
      m.classList.remove('open');
    });
  }
});

// Small helper: read all inputs of a form into an object { name: value }
function formData(form) {
  var data = {};
  new FormData(form).forEach(function (value, key) {
    data[key] = typeof value == 'string' ? value.trim() : value;
  });
  return data;
}
