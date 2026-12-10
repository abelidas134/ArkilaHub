// Record Pickup (FR-PAY-05) - staff

requireRole(['staff']);
setupSidebar('pickup');

var bookings = [];
var selectedId = getParam('id');

function depositPaid(b) {
  return sumPayments(b, ['Security Deposit']) >= b.deposit;
}

function renderList() {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var list = bookings.filter(function (b) {
    return !q || (b.ref + ' ' + b.customer.full_name + ' ' + b.vehicle.model).toLowerCase().indexOf(q) != -1;
  });
  document.getElementById('list').innerHTML = list.length ? list.map(function (b) {
    return '<li><button class="' + (b.booking_id == selectedId ? 'active' : '') + '" data-id="' + b.booking_id + '">' +
      '<div class="top"><span>' + esc(b.ref) + '</span>' + statusPill(depositPaid(b) ? 'Paid' : 'Unpaid') + '</div>' +
      '<strong>' + esc(b.customer.full_name) + '</strong>' +
      '<div class="when">' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' · ' + fmtDateTime(b.pickup_date) + '</div>' +
    '</button></li>';
  }).join('') : '<li class="muted">No approved bookings waiting for pick-up.</li>';
}

function renderForm() {
  var area = document.getElementById('formArea');
  var b = bookings.filter(function (x) { return x.booking_id == selectedId; })[0];
  if (!b) return;

  var html = '<div class="panel-head"><div><h2 class="panel-title">' + esc(b.ref) + ' · ' + esc(b.customer.full_name) + '</h2>' +
    '<p class="small muted">' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' (' + esc(b.vehicle.plate_no) + ') · scheduled ' + fmtDateTime(b.pickup_date) + ' at ' + esc(b.pickup_location) + '</p></div>' +
    '<a class="btn btn-outline btn-sm" href="agreement.html?id=' + b.booking_id + '">Agreement</a></div>';

  if (!depositPaid(b)) {
    html += '<div class="notice red"><div><strong>Security deposit not paid</strong>Collect ' + peso(b.deposit - sumPayments(b, ['Security Deposit'])) + ' before releasing the car.' +
      '<div style="margin-top:8px"><button class="btn btn-primary btn-sm" id="cashBtn">Record cash payment</button></div></div></div>';
  }

  html += '<form id="pickupForm" class="' + (depositPaid(b) ? '' : 'hidden') + '">' +
    '<div class="form-grid">' +
      '<div class="field"><label for="at">Pick-up date &amp; time</label><input type="datetime-local" id="at" value="' + toInputDateTime(new Date()) + '"></div>' +
      '<div class="field"><label for="mileage">Odometer (km)</label><input type="number" id="mileage" min="0" placeholder="e.g. 25400"></div>' +
      '<div class="field full"><label>Fuel level</label><div id="fuel"></div></div>' +
      '<div class="field full"><label for="condition">Condition</label><textarea id="condition" placeholder="Scratches, dents, interior, tires…"></textarea></div>' +
      '<div class="full"><span class="label">Checklist</span><div class="checklist">' +
        '<label class="check"><input type="checkbox" required> Checked the driver\'s license (' + esc(b.customer.license_no || '—') + ')</label>' +
        '<label class="check"><input type="checkbox" required> Renter signed the rental agreement</label>' +
        '<label class="check"><input type="checkbox"> Spare tire and tools are complete</label>' +
        '<label class="check"><input type="checkbox"> Took photos of all sides of the car</label>' +
      '</div></div>' +
    '</div>' +
    '<p class="form-error" id="err"></p>' +
    '<div class="form-actions"><button class="btn btn-primary">Release car &amp; start rental</button></div>' +
  '</form>';

  area.innerHTML = html;
  fuelGauge(document.getElementById('fuel'), 'fuel', 8);

  var cash = document.getElementById('cashBtn');
  if (cash) cash.addEventListener('click', function () { openCashPayment(b, load); });

  document.getElementById('pickupForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var err = document.getElementById('err');
    var mileage = document.getElementById('mileage').value;
    var condition = document.getElementById('condition').value.trim();
    if (!mileage || !condition) {
      err.textContent = 'Enter the odometer reading and the car\'s condition.';
      return;
    }
    try {
      var done = await apiRecordPickup(b.booking_id, {
        at: new Date(document.getElementById('at').value).toISOString(),
        fuel: fuelValue('fuel'),
        mileage: Number(mileage),
        condition: condition,
        staff: me.full_name
      });
      area.innerHTML = '<div class="result" style="padding:20px"><div class="result-icon ok">✓</div>' +
        '<h2>RENTAL STARTED</h2><p>' + esc(done.vehicle.brand + ' ' + done.vehicle.model) + ' is now <b>Rented</b>. Return due ' + fmtDateTime(done.return_date) + '.</p>' +
        '<div class="form-actions"><a class="btn btn-outline" href="agreement.html?id=' + done.booking_id + '">Print agreement</a><a class="btn btn-primary" href="dashboard.html">Back to dashboard</a></div></div>';
      selectedId = null;
      bookings = bookings.filter(function (x) { return x.booking_id != done.booking_id; });
      renderList();
    } catch (error) {
      err.textContent = error.message;
    }
  });
}

async function load() {
  var all = await apiGetBookings();
  bookings = all.filter(function (b) { return b.status == 'Approved'; })
    .sort(function (a, b) { return new Date(a.pickup_date) - new Date(b.pickup_date); });
  renderList();
  renderForm();
}

document.getElementById('q').addEventListener('input', renderList);
document.getElementById('list').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-id]');
  if (!btn) return;
  selectedId = btn.dataset.id;
  history.replaceState(null, '', '?id=' + selectedId);
  renderList();
  renderForm();
});

load();
