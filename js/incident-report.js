// Incident Report (FR-RPT-04) - staff and admin record a report

requireRole(['staff', 'admin']);
setupSidebar(me.role == 'admin' ? 'incidents' : 'incident');

var bookings = [];

async function setup() {
  var vehicles = await apiGetVehicles();
  bookings = await apiGetBookings();
  document.getElementById('vehicle').innerHTML = '<option value="">Select vehicle</option>' + vehicles.map(function (v) {
    return '<option value="' + v.vehicle_id + '">' + esc(v.brand + ' ' + v.model + ' · ' + v.plate_no) + '</option>';
  }).join('');
  document.getElementById('date').value = toInputDateTime(new Date());
  document.getElementById('date').max = toInputDateTime(new Date());
  if (me.role == 'admin') document.getElementById('allLink').classList.remove('hidden');
  loadRecent();
}

// only show bookings of the chosen vehicle (ongoing first)
document.getElementById('vehicle').addEventListener('change', function () {
  var vid = this.value;
  var list = bookings.filter(function (b) {
    return b.vehicle_id == vid && (b.status == 'Ongoing' || b.status == 'Completed');
  }).sort(function (a, b) { return (a.status == 'Ongoing' ? -1 : 1) - (b.status == 'Ongoing' ? -1 : 1) || new Date(b.pickup_date) - new Date(a.pickup_date); });
  document.getElementById('booking').innerHTML = '<option value="">No booking</option>' + list.map(function (b, i) {
    return '<option value="' + b.booking_id + '"' + (i == 0 && b.status == 'Ongoing' ? ' selected' : '') + '>' + esc(b.ref + ' · ' + b.customer.full_name + ' (' + b.status + ')') + '</option>';
  }).join('');
});

async function loadRecent() {
  var list = (await apiGetIncidents()).slice(0, 5);
  document.getElementById('recent').innerHTML = list.length ? list.map(function (i) {
    return '<li><div class="thumb"><img src="' + esc(i.vehicle.photo_url) + '" alt=""></div>' +
      '<div class="grow"><strong>' + esc(i.vehicle.brand + ' ' + i.vehicle.model) + ' · ' + peso(i.estimated_cost, true) + '</strong>' +
      '<span>' + fmtDate(i.incident_date) + ' · ' + esc(i.booking_ref) + ' · by ' + esc(i.reported_by) + '</span>' +
      '<div class="small">' + esc(i.description) + '</div></div></li>';
  }).join('') : '<li class="muted">No reports yet.</li>';
}

document.getElementById('incForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var err = document.getElementById('err');
  err.textContent = '';
  try {
    await apiAddIncident({
      vehicle_id: document.getElementById('vehicle').value,
      booking_id: document.getElementById('booking').value,
      incident_date: new Date(document.getElementById('date').value).toISOString(),
      description: document.getElementById('desc').value.trim(),
      estimated_cost: document.getElementById('cost').value,
      reported_by: me.full_name
    });
    this.reset();
    document.getElementById('date').value = toInputDateTime(new Date());
    document.getElementById('booking').innerHTML = '<option value="">No booking</option>';
    toast('Incident report saved.');
    loadRecent();
  } catch (error) {
    err.textContent = error.message;
  }
});

setup();
