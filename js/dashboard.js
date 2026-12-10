// Dashboard (FR-RPT-01) - staff and admin

requireRole(['staff', 'admin']);
setupSidebar('dashboard');

var FLEET_COLORS = {
  'Available': '#2e9e4f',
  'Reserved': '#2f6fdb',
  'Rented': '#FFC000',
  'Under Maintenance': '#d23c3c',
  'Unavailable': '#8c8c8c'
};

function row(b, when, action) {
  return '<li>' +
    '<div class="thumb"><img src="' + esc(b.vehicle.photo_url) + '" alt=""></div>' +
    '<div class="grow"><strong>' + esc(b.customer.full_name) + ' · ' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '</strong>' +
    '<span>' + esc(b.ref) + ' · ' + when + '</span></div>' + action + '</li>';
}

async function load() {
  var now = new Date();
  var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  document.getElementById('today').textContent = 'Good day, ' + me.full_name.split(' ')[0] + '! Today is ' + days[now.getDay()] + ', ' + fmtDate(now) + '.';

  var d = await apiGetDashboard();

  document.getElementById('stats').innerHTML =
    '<div class="stat yellow"><div class="label">Total bookings</div><div class="value">' + d.total_bookings + '</div><div class="foot">All time</div></div>' +
    '<div class="stat"><div class="label">Available vehicles</div><div class="value">' + d.available_vehicles + '<span class="small muted" style="font-family:Poppins"> / ' + d.total_vehicles + '</span></div><div class="foot">Ready to rent now</div></div>' +
    '<div class="stat"><div class="label">Ongoing rentals</div><div class="value">' + d.ongoing_rentals + '</div><div class="foot">Cars out on the road</div></div>' +
    '<div class="stat' + (d.overdue_rentals ? ' maroon' : '') + '"><div class="label">Overdue rentals</div><div class="value">' + d.overdue_rentals + '</div><div class="foot">' + (d.overdue_rentals ? 'Past their return time' : 'All on time') + '</div></div>';

  var staff = me.role == 'staff';

  document.getElementById('pickups').innerHTML = d.upcoming_pickups.length ? d.upcoming_pickups.map(function (b) {
    var action = b.payment_status == 'Paid'
      ? (staff ? '<a class="btn btn-primary btn-sm" href="record-pickup.html?id=' + b.booking_id + '">Pickup</a>' : statusPill('Paid'))
      : statusPill('Unpaid');
    return row(b, fmtDateTime(b.pickup_date), action);
  }).join('') : '<li class="muted">No pick-ups in the next 3 days.</li>';

  document.getElementById('returns').innerHTML = d.due_returns.length ? d.due_returns.map(function (b) {
    var late = b.rental_status == 'Overdue';
    var action = staff
      ? '<a class="btn ' + (late ? 'btn-danger' : 'btn-primary') + ' btn-sm" href="record-return.html?id=' + b.booking_id + '">Return</a>'
      : statusPill(b.rental_status);
    return row(b, (late ? '<b style="color:var(--st-red)">Overdue</b> since ' : 'Due ') + fmtDateTime(b.return_date), action);
  }).join('') : '<li class="muted">No returns due.</li>';

  var total = d.total_vehicles;
  var bar = '', legend = '';
  Object.keys(FLEET_COLORS).forEach(function (s) {
    var n = d.fleet[s] || 0;
    if (!n) return;
    bar += '<span style="width:' + (n / total * 100) + '%;background:' + FLEET_COLORS[s] + '" title="' + s + ': ' + n + '"></span>';
    legend += '<span><i style="background:' + FLEET_COLORS[s] + '"></i>' + s + ' <b>' + n + '</b></span>';
  });
  document.getElementById('fleetBar').innerHTML = bar;
  document.getElementById('fleetLegend').innerHTML = legend;

  document.getElementById('recent').innerHTML = d.recent.map(function (b) {
    return '<tr style="cursor:pointer" data-id="' + b.booking_id + '">' +
      '<td><strong>' + esc(b.ref) + '</strong></td>' +
      '<td>' + esc(b.customer.full_name) + '</td>' +
      '<td>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '</td>' +
      '<td class="nowrap">' + fmtDate(b.pickup_date) + '</td>' +
      '<td>' + statusPill(b.status) + '</td></tr>';
  }).join('');
}

document.getElementById('recent').addEventListener('click', function (e) {
  var tr = e.target.closest('[data-id]');
  if (tr) showBookingDetails(tr.dataset.id, load);
});

load();
