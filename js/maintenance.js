// Maintenance Entry (FR-FLT-04) - staff and admin

requireRole(['staff', 'admin']);
setupSidebar('maintenance');

var entries = [];

async function loadVehicles() {
  var vehicles = await apiGetVehicles();
  document.getElementById('vehicle').innerHTML = '<option value="">Select vehicle</option>' + vehicles.map(function (v) {
    return '<option value="' + v.vehicle_id + '">' + esc(v.brand + ' ' + v.model + ' · ' + v.plate_no) + ' (' + v.status + ')</option>';
  }).join('');
  if (getParam('vehicle')) document.getElementById('vehicle').value = getParam('vehicle');
}

function render() {
  var show = document.getElementById('show').value;
  var list = show == 'open' ? entries.filter(function (m) { return !m.done; }) : entries;
  document.getElementById('rows').innerHTML = list.length ? list.map(function (m) {
    return '<tr>' +
      '<td class="nowrap">' + fmtDate(m.service_date) + '</td>' +
      '<td>' + esc(m.vehicle.brand + ' ' + m.vehicle.model) + '<div class="small muted">' + esc(m.vehicle.plate_no) + '</div></td>' +
      '<td>' + esc(m.description) + '</td>' +
      '<td class="num">' + peso(m.cost) + '</td>' +
      '<td>' + (m.done ? statusPill('Completed') : statusPill('Under Maintenance')) + '</td>' +
      '<td class="actions">' + (m.done ? '' : '<button class="btn btn-outline btn-sm" data-done="' + m.maintenance_id + '">Mark done</button>') + '</td>' +
    '</tr>';
  }).join('') : tableMessage(6, show == 'open' ? 'No vehicles are in maintenance.' : 'No records yet.');
}

async function load() {
  entries = await apiGetMaintenance();
  render();
}

document.getElementById('date').value = toInputDate(new Date());
document.getElementById('show').addEventListener('change', render);

document.getElementById('rows').addEventListener('click', async function (e) {
  var b = e.target.closest('[data-done]');
  if (!b) return;
  await apiCompleteMaintenance(b.dataset.done);
  toast('Marked as done. The vehicle is available again if no other work is open.');
  load();
  loadVehicles();
});

document.getElementById('maintForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var err = document.getElementById('err');
  err.textContent = '';
  try {
    await apiAddMaintenance(document.getElementById('vehicle').value, {
      service_date: new Date(document.getElementById('date').value + 'T09:00').toISOString(),
      description: document.getElementById('desc').value.trim(),
      cost: document.getElementById('cost').value,
      mark_under_maintenance: document.getElementById('markUnder').checked,
      recorded_by: me.full_name
    });
    this.reset();
    document.getElementById('date').value = toInputDate(new Date());
    toast('Maintenance entry saved.');
    load();
    loadVehicles();
  } catch (error) {
    err.textContent = error.message;
  }
});

loadVehicles();
load();
