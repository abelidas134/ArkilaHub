// Fleet List (FR-FLT-05) - staff and admin

requireRole(['staff', 'admin']);
setupSidebar('fleet');

var vehicles = [];
var statusFilter = getParam('status') || '';
var STATUSES = ['Available', 'Reserved', 'Rented', 'Under Maintenance', 'Unavailable'];

function renderChips() {
  var html = '<button class="chip' + (statusFilter == '' ? ' active' : '') + '" data-s="">All <b>' + vehicles.length + '</b></button>';
  STATUSES.forEach(function (s) {
    var n = vehicles.filter(function (v) { return v.status == s; }).length;
    html += '<button class="chip' + (statusFilter == s ? ' active' : '') + '" data-s="' + s + '">' + s + ' <b>' + n + '</b></button>';
  });
  document.getElementById('chips').innerHTML = html;
}

function render() {
  renderChips();
  var q = document.getElementById('q').value.trim().toLowerCase();
  var type = document.getElementById('type').value;
  var list = vehicles.filter(function (v) {
    if (statusFilter && v.status != statusFilter) return false;
    if (type && v.type != type) return false;
    if (q && (v.plate_no + ' ' + v.brand + ' ' + v.model).toLowerCase().indexOf(q) == -1) return false;
    return true;
  });
  document.getElementById('rows').innerHTML = list.length ? list.map(function (v) {
    return '<tr>' +
      '<td>' + vehCell(v) + '</td>' +
      '<td>' + v.seats + '</td>' +
      '<td>' + esc(v.transmission) + '</td>' +
      '<td>' + statusPill(v.status) + '</td>' +
      '<td>' + (v.current_booking ? '<a href="all-bookings.html?q=' + v.current_booking + '">' + v.current_booking + '</a>' : '<span class="muted">—</span>') + '</td>' +
      '<td>' + (v.next_booking ? '<a href="all-bookings.html?q=' + v.next_booking.ref + '">' + v.next_booking.ref + '</a><div class="small muted">' + fmtDateTime(v.next_booking.pickup_date) + '</div>' : '<span class="muted">—</span>') + '</td>' +
      '<td class="num">' + peso(v.daily_rate) + '</td>' +
    '</tr>';
  }).join('') : tableMessage(7, 'No vehicles match.');
}

async function load() {
  vehicles = await apiGetVehicles();
  render();
}

document.getElementById('chips').addEventListener('click', function (e) {
  var c = e.target.closest('[data-s]');
  if (!c) return;
  statusFilter = c.dataset.s;
  render();
});
document.getElementById('q').addEventListener('input', render);
document.getElementById('type').addEventListener('change', render);

load();
