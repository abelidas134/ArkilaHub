// =========================================================
// layout.js - draws the top bar (customers) or the side menu
// (staff and admin) so every page has the same header.
//
// Customer page:   <header id="topbar"></header>
//                  setupTopbar('browse');
//
// Staff/Admin page: <div class="shell">
//                     <aside id="sidebar"></aside>
//                     <div class="shell-main"> ... </div>
//                   </div>
//                   setupSidebar('dashboard');
// =========================================================

var ICONS = {
  user: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 14a8 8 0 0 1-6-2.7C6.1 15.7 9.4 15 12 15s5.9.7 6 2.3A8 8 0 0 1 12 20Z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="#FFC000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#451010"/><circle cx="11" cy="11" r="4.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M14.5 14.5L18 18" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  bookings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15h3"/></svg>',
  pickup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M18 5l2 2"/></svg>',
  return: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  fleet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17H3v-5l2-5h11l3 5h2v5h-2"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/><path d="M9.5 17.5h5M5 12h16"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0 5 5L22 14l-8 8-2.3-2.3a4 4 0 0 0-5-5L3 11l8-8 3.7 3.3z" transform="scale(.9) translate(1 1)"/></svg>',
  payments: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>'
};

function logoHtml(href) {
  return '<a href="' + href + '" class="brand" aria-label="ArkilaHub home">' +
    '<img src="images/logo.svg" alt="">' +
    '<span>ARKILAHUB</span></a>';
}

// Top-left "<" button used beside page titles
function backButton(href) {
  return '<a href="' + href + '" class="back-btn" aria-label="Go back">' + ICONS.back + '</a>';
}


// ---------------------------------------------------------
// CUSTOMER TOP BAR
// ---------------------------------------------------------
var CUSTOMER_NAV = [
  { key: 'browse', label: 'Browse Vehicles', href: 'browse-vehicles.html' },
  { key: 'bookings', label: 'My Bookings', href: 'my-bookings.html' },
  { key: 'payments', label: 'My Payments', href: 'my-payments.html' },
  { key: 'history', label: 'Rental History', href: 'rental-history.html' }
];

function setupTopbar(active) {
  var bar = document.getElementById('topbar');
  var user = getCurrentUser();
  bar.className = 'topbar';

  var html = logoHtml(user ? 'browse-vehicles.html' : 'index.html');

  if (user && user.role == 'customer') {
    html += '<nav class="topnav" aria-label="Main">';
    CUSTOMER_NAV.forEach(function (item) {
      html += '<a href="' + item.href + '"' + (item.key == active ? ' class="active" aria-current="page"' : '') + '>' + item.label + '</a>';
    });
    html += '</nav>';
    html += '<button class="menu-toggle" aria-label="Open menu"><span></span></button>';
    html += profileMenu(user);
  } else if (user) {
    // staff/admin looking at a customer page
    html += '<nav class="topnav"><a href="dashboard.html">Back to dashboard</a></nav>';
    html += profileMenu(user);
  } else {
    html += '<nav class="topnav public">' +
      '<a href="login.html">Log in</a>' +
      '<a href="register.html" class="btn btn-yellow btn-sm">Sign up</a></nav>';
  }

  bar.innerHTML = html;

  var toggle = bar.querySelector('.menu-toggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      bar.classList.toggle('nav-open');
    });
  }
  wireProfileMenu(bar);
}

function profileMenu(user) {
  var links = user.role == 'customer'
    ? '<a href="profile.html">My Profile</a><a href="my-bookings.html">My Bookings</a>'
    : '<a href="dashboard.html">Dashboard</a>';
  return '<div class="profile">' +
    '<button class="profile-btn" aria-haspopup="true" aria-expanded="false">' + ICONS.user +
    '<span>' + esc(user.full_name) + '</span></button>' +
    '<div class="profile-menu" role="menu">' +
    '<div class="role">' + esc(user.full_name) + '<br>' + esc(user.role) + '</div>' +
    links +
    '<button type="button" data-logout>Log out</button>' +
    '</div></div>';
}

function wireProfileMenu(root) {
  var profile = root.querySelector('.profile');
  if (profile) {
    var btn = profile.querySelector('.profile-btn');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      profile.classList.toggle('open');
      btn.setAttribute('aria-expanded', profile.classList.contains('open'));
    });
    document.addEventListener('click', function () {
      profile.classList.remove('open');
    });
  }
  root.querySelectorAll('[data-logout]').forEach(function (b) {
    b.addEventListener('click', logoutUser);
  });
}


// ---------------------------------------------------------
// STAFF / ADMIN SIDE MENU
// ---------------------------------------------------------
var STAFF_NAV = [
  { group: 'Overview' },
  { key: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'dashboard', roles: ['staff', 'admin'] },
  { group: 'Rentals' },
  { key: 'bookings', label: 'All Bookings', href: 'all-bookings.html', icon: 'bookings', roles: ['staff', 'admin'] },
  { key: 'pickup', label: 'Record Pickup', href: 'record-pickup.html', icon: 'pickup', roles: ['staff'] },
  { key: 'return', label: 'Record Return', href: 'record-return.html', icon: 'return', roles: ['staff'] },
  { key: 'payments', label: 'Payment Records', href: 'payment-records.html', icon: 'payments', roles: ['staff', 'admin'] },
  { group: 'Fleet' },
  { key: 'fleet', label: 'Fleet List', href: 'fleet.html', icon: 'fleet', roles: ['staff', 'admin'] },
  { key: 'maintenance', label: 'Maintenance Entry', href: 'maintenance.html', icon: 'wrench', roles: ['staff', 'admin'] },
  { soon: true, key: 'vehicles', label: 'Vehicles & Rates', href: 'manage-vehicles.html', icon: 'tag', roles: ['admin'] },
  { group: 'Reports' },
  { key: 'incident', label: 'Incident Report', href: 'incident-report.html', icon: 'alert', roles: ['staff'] },
  { key: 'incidents', label: 'Incident Reports', href: 'incident-reports.html', icon: 'alert', roles: ['admin'] },
  { soon: true, key: 'sales', label: 'Sales Report', href: 'sales-report.html', icon: 'chart', roles: ['admin'] },
  { soon: true, key: 'maint-report', label: 'Maintenance Cost', href: 'maintenance-report.html', icon: 'file', roles: ['admin'] },
  { group: 'Admin', roles: ['admin'] },
  { soon: true, key: 'accounts', label: 'Manage Accounts', href: 'manage-accounts.html', icon: 'users', roles: ['admin'] }
];

function setupSidebar(active) {
  var user = getCurrentUser();
  var side = document.getElementById('sidebar');
  var shell = document.querySelector('.shell');
  side.className = 'sidebar';
  side.setAttribute('aria-label', 'Main menu');

  var html = logoHtml('dashboard.html');
  var pendingGroup = null;

  STAFF_NAV.forEach(function (item) {
    if (item.group) {
      pendingGroup = (!item.roles || item.roles.indexOf(user.role) != -1) ? item.group : null;
      return;
    }
    if (item.roles.indexOf(user.role) == -1) return;
    if (pendingGroup) {
      html += '<div class="side-label">' + pendingGroup + '</div>';
      pendingGroup = null;
    }
    if (item.soon) {
      // screen not built yet (part 2)
      html += '<span class="side-link soon" aria-disabled="true">' + ICONS[item.icon] + '<span>' + item.label + '</span><em>soon</em></span>';
      return;
    }
    html += '<a class="side-link' + (item.key == active ? ' active' : '') + '" href="' + item.href + '"' +
      (item.key == active ? ' aria-current="page"' : '') + '>' + ICONS[item.icon] + '<span>' + item.label + '</span></a>';
  });

  html += '<div class="side-user"><strong>' + esc(user.full_name) + '</strong>' +
    '<span class="role">' + esc(user.role) + '</span><br>' +
    '<button type="button" data-logout>Log out</button></div>';

  side.innerHTML = html;
  wireProfileMenu(side);

  // top bar with the menu button (only visible on small screens)
  var main = shell.querySelector('.shell-main');
  var top = document.createElement('div');
  top.className = 'shell-top';
  top.innerHTML = logoHtml('dashboard.html') + '<button class="menu-toggle" aria-label="Open menu"><span></span></button>';
  main.insertBefore(top, main.firstChild);
  top.querySelector('.menu-toggle').addEventListener('click', function (e) {
    e.stopPropagation();
    shell.classList.toggle('nav-open');
  });
  document.addEventListener('click', function (e) {
    if (!side.contains(e.target)) shell.classList.remove('nav-open');
  });
}

// Small helper for the "Loading…" / "Nothing here" rows in tables
function tableMessage(cols, text) {
  return '<tr><td colspan="' + cols + '" class="empty">' + text + '</td></tr>';
}
