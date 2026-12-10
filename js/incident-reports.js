// Incident Reports - view and search (FR-RPT-04) - admin

requireRole(['admin']);
setupSidebar('incidents');

var list = [];

function render() {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var from = document.getElementById('from').value;
  var to = document.getElementById('to').value;
  var rows = list.filter(function (i) {
    if (q && (i.vehicle.brand + ' ' + i.vehicle.model + ' ' + i.vehicle.plate_no + ' ' + i.booking_ref + ' ' + i.customer + ' ' + i.description).toLowerCase().indexOf(q) == -1) return false;
    if (from && new Date(i.incident_date) < new Date(from + 'T00:00')) return false;
    if (to && new Date(i.incident_date) > new Date(to + 'T23:59')) return false;
    return true;
  });

  var cost = rows.reduce(function (s, i) { return s + i.estimated_cost; }, 0);
  var cars = {};
  rows.forEach(function (i) { cars[i.vehicle_id] = true; });
  document.getElementById('stats').innerHTML =
    '<div class="stat yellow"><div class="label">Reports</div><div class="value">' + rows.length + '</div></div>' +
    '<div class="stat"><div class="label">Vehicles involved</div><div class="value">' + Object.keys(cars).length + '</div></div>' +
    '<div class="stat"><div class="label">Estimated cost</div><div class="value">' + peso(cost, true) + '</div></div>';

  document.getElementById('rows').innerHTML = rows.length ? rows.map(function (i) {
    return '<tr>' +
      '<td class="nowrap">' + fmtDateTime(i.incident_date) + '</td>' +
      '<td>' + esc(i.vehicle.brand + ' ' + i.vehicle.model) + '<div class="small muted">' + esc(i.vehicle.plate_no) + '</div></td>' +
      '<td class="nowrap">' + esc(i.booking_ref) + '<div class="small muted">' + esc(i.customer) + '</div></td>' +
      '<td style="max-width:360px">' + esc(i.description) + '</td>' +
      '<td class="num">' + peso(i.estimated_cost) + '</td>' +
      '<td>' + esc(i.reported_by) + '</td>' +
    '</tr>';
  }).join('') : tableMessage(6, 'No incident reports match.');
}

async function load() {
  list = await apiGetIncidents();
  render();
}

['q', 'from', 'to'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', render);
});

load();
