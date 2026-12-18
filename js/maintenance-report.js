// Vehicle Maintenance Cost Report (FR-RPT-03) - admin

requireRole(['admin']);
setupSidebar('maint-report');
document.getElementById('exportBtn').dataset.kind = 'maintenance';

async function load(from, to) {
  try {
    var r = await apiGetMaintenanceReport(from, to);

    document.getElementById('stats').innerHTML =
      '<div class="stat yellow"><div class="label">Total maintenance cost</div><div class="value">' + peso(r.total, true) + '</div></div>' +
      '<div class="stat"><div class="label">Entries</div><div class="value">' + r.rows.length + '</div></div>' +
      '<div class="stat"><div class="label">Vehicles serviced</div><div class="value">' + r.per_vehicle.length + '</div></div>';

    document.getElementById('bars').innerHTML = r.per_vehicle.length
      ? barsHtml(r.per_vehicle, function (x) { return x.vehicle.brand + ' ' + x.vehicle.model; }, function (x) { return x.cost; }, true)
      : '<li class="muted">No maintenance in this period.</li>';

    document.getElementById('vehRows').innerHTML = r.per_vehicle.map(function (x) {
      return '<tr><td>' + esc(x.vehicle.brand + ' ' + x.vehicle.model) + '</td><td class="nowrap">' + esc(x.vehicle.plate_no) + '</td>' +
        '<td class="num">' + x.count + '</td><td class="num">' + peso(x.cost) + '</td></tr>';
    }).join('');
    document.getElementById('vehFoot').innerHTML = r.per_vehicle.length
      ? '<tr><td colspan="2">Total</td><td class="num">' + r.rows.length + '</td><td class="num">' + peso(r.total) + '</td></tr>' : '';

    document.getElementById('rows').innerHTML = r.rows.length ? r.rows.map(function (m) {
      return '<tr><td class="nowrap">' + fmtDate(m.service_date) + '</td>' +
        '<td>' + esc(m.vehicle.brand + ' ' + m.vehicle.model) + '<div class="small muted">' + esc(m.vehicle.plate_no) + '</div></td>' +
        '<td>' + esc(m.description) + '</td>' +
        '<td>' + (m.done ? statusPill('Completed') : statusPill('Under Maintenance')) + '</td>' +
        '<td class="num">' + peso(m.cost) + '</td></tr>';
    }).join('') : tableMessage(5, 'No maintenance in this period.');
  } catch (error) {
    document.getElementById('rows').innerHTML = tableMessage(5, esc(error.message));
  }
}

setupRange(load);
