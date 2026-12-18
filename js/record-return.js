// Record Return (FR-PAY-06, FR-PAY-07) - staff

requireRole(['staff']);
setupSidebar('return');

var bookings = [];
var selectedId = getParam('id');

function renderList() {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var list = bookings.filter(function (b) {
    return !q || (b.ref + ' ' + b.customer.full_name + ' ' + b.vehicle.model).toLowerCase().indexOf(q) != -1;
  });
  document.getElementById('list').innerHTML = list.length ? list.map(function (b) {
    return '<li><button class="' + (b.booking_id == selectedId ? 'active' : '') + '" data-id="' + b.booking_id + '">' +
      '<div class="top"><span>' + esc(b.ref) + '</span>' + statusPill(b.rental_status) + '</div>' +
      '<strong>' + esc(b.customer.full_name) + '</strong>' +
      '<div class="when">' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' · due ' + fmtDateTime(b.return_date) + '</div>' +
    '</button></li>';
  }).join('') : '<li class="muted">No cars are out on rent.</li>';
}

function readRecord() {
  return {
    at: new Date(document.getElementById('at').value).toISOString(),
    fuel: fuelValue('fuelIn'),
    mileage: Number(document.getElementById('mileage').value || 0),
    condition: document.getElementById('condition').value.trim(),
    damages: document.getElementById('damages').value.trim(),
    damage_cost: Number(document.getElementById('damageCost').value || 0),
    needs_maintenance: document.getElementById('needsMaint').checked,
    staff: me.full_name
  };
}

function chargesHtml(b, c) {
  var owe = c.balance_due > 0;
  return '<div class="charges ' + (owe ? 'owe' : 'refund') + '">' +
    '<dl class="kv">' +
      '<dt>Late return' + (c.late_hours ? ' (' + c.late_hours + ' hr × ' + peso(b.vehicle.late_fee, true) + ')' : '') + '</dt><dd>' + peso(c.late_fee) + '</dd>' +
      '<dt>Fuel' + (c.missing_fuel ? ' (' + c.missing_fuel + '/8 missing)' : '') + '</dt><dd>' + peso(c.fuel_charge) + '</dd>' +
      '<dt>Damage</dt><dd>' + peso(c.damage_charge) + '</dd>' +
      (c.unpaid_fee ? '<dt>Rental fee not yet paid</dt><dd>' + peso(c.unpaid_fee) + '</dd>' : '') +
      '<dt class="total">Total charges</dt><dd class="total">' + peso(c.total_charges + (c.unpaid_fee || 0)) + '</dd>' +
      '<dt>Security deposit</dt><dd>' + peso(b.deposit) + '</dd>' +
    '</dl>' +
    '<p style="margin-top:12px" class="small">' + (owe ? 'Balance due from renter' : 'Refund to renter') + '</p>' +
    '<div class="big">' + peso(owe ? c.balance_due : c.refundable) + '</div>' +
  '</div>';
}

function renderForm() {
  var area = document.getElementById('formArea');
  var b = bookings.filter(function (x) { return x.booking_id == selectedId; })[0];
  if (!b) return;
  var pr = b.pickup_record || { fuel: 8, mileage: 0 };

  area.innerHTML =
    '<div class="panel-head"><div><h2 class="panel-title">' + esc(b.ref) + ' · ' + esc(b.customer.full_name) + '</h2>' +
    '<p class="small muted">' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' (' + esc(b.vehicle.plate_no) + ') · due ' + fmtDateTime(b.return_date) +
    ' · out with ' + pr.fuel + '/8 fuel, ' + Number(pr.mileage).toLocaleString() + ' km</p></div>' + statusPill(b.rental_status) + '</div>' +
    '<div class="grid-2 wide-left">' +
      '<form id="returnForm">' +
        '<div class="form-grid">' +
          '<div class="field"><label for="at">Returned at</label><input type="datetime-local" id="at" value="' + toInputDateTime(new Date()) + '"></div>' +
          '<div class="field"><label for="mileage">Odometer (km)</label><input type="number" id="mileage" min="' + pr.mileage + '" placeholder="more than ' + Number(pr.mileage).toLocaleString() + '"></div>' +
          '<div class="field full"><label>Fuel level</label><div id="fuel"></div></div>' +
          '<div class="field full"><label for="condition">Condition</label><textarea id="condition" style="min-height:70px" placeholder="Interior, exterior, tires…"></textarea></div>' +
          '<div class="field"><label for="damages">Damages (if any)</label><input type="text" id="damages" placeholder="e.g. dent on left door"></div>' +
          '<div class="field"><label for="damageCost">Damage cost (₱)</label><input type="number" id="damageCost" min="0" value="0"></div>' +
          '<label class="check full"><input type="checkbox" id="needsMaint"> Send the car to maintenance after this return</label>' +
        '</div>' +
        '<p class="form-error" id="err"></p>' +
        '<div class="form-actions"><button class="btn btn-primary">Save return</button></div>' +
      '</form>' +
      '<div><span class="label">Charges preview</span><div id="preview"></div></div>' +
    '</div>';

  fuelGauge(document.getElementById('fuel'), 'fuelIn', pr.fuel);

  function preview() {
    var rec = readRecord();
    document.getElementById('preview').innerHTML = chargesHtml(b, computeReturnCharges(b, b.vehicle, rec));
  }
  area.querySelector('#returnForm').addEventListener('input', preview);
  area.querySelector('#returnForm').addEventListener('change', preview);
  preview();

  document.getElementById('returnForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var err = document.getElementById('err');
    var rec = readRecord();
    if (!rec.mileage || rec.mileage < pr.mileage) {
      err.textContent = 'Enter an odometer reading of at least ' + Number(pr.mileage).toLocaleString() + ' km.';
      return;
    }
    if (!rec.condition) {
      err.textContent = 'Describe the car\'s condition.';
      return;
    }
    if (rec.damage_cost > 0 && !rec.damages) {
      err.textContent = 'Describe the damage you are charging for.';
      return;
    }
    try {
      var done = await apiRecordReturn(b.booking_id, rec);
      // it is back, so take it off the "out on rent" list
      bookings = bookings.filter(function (x) { return x.booking_id != done.booking_id; });
      renderList();
      showSettle(done);
    } catch (error) {
      err.textContent = error.message;
    }
  });
}

// Step 2: give back the deposit or collect the balance (FR-PAY-07)
function showSettle(b) {
  var c = b.charges;
  var owe = c.balance_due > 0;
  var nothing = !owe && c.refundable == 0;
  var area = document.getElementById('formArea');
  area.innerHTML =
    '<div class="panel-head"><h2 class="panel-title">' + esc(b.ref) + ' returned · invoice ' + esc(b.invoice_no) + '</h2>' + statusPill('Returned') + '</div>' +
    '<div class="grid-2">' +
      '<div>' + chargesHtml(b, c) + '</div>' +
      '<form id="settleForm">' +
        '<p style="margin-bottom:14px">' + (nothing ? 'Nothing to refund or collect.' : owe ? 'Collect the balance from the renter, then save.' : 'Give the refund to the renter, then save.') + '</p>' +
        (nothing ? '' : '<div class="field"><label for="method">' + (owe ? 'Paid by' : 'Refunded through') + '</label><select id="method"><option>Cash</option><option>GCash</option><option>Maya</option></select></div>') +
        '<p class="form-error" id="err"></p>' +
        '<div class="form-actions"><a class="btn btn-outline" href="receipt.html?booking=' + b.booking_id + '">View invoice</a>' +
        '<button class="btn btn-primary">' + (nothing ? 'Close rental' : owe ? 'Record balance payment' : 'Record refund') + '</button></div>' +
      '</form>' +
    '</div>';

  document.getElementById('settleForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    try {
      var m = document.getElementById('method');
      await apiSettleReturn(b.booking_id, m ? m.value : 'Cash', me.full_name);
      toast(b.ref + ' completed.');
      area.innerHTML = '<div class="empty"><img src="images/cars/car-hatchback.png" alt=""><strong>Rental completed.</strong><br>' +
        '<a href="receipt.html?booking=' + b.booking_id + '">Print invoice</a> · <a href="dashboard.html">Dashboard</a></div>';
      selectedId = null;
      load();
    } catch (error) {
      document.getElementById('err').textContent = error.message;
    }
  });
}

async function load() {
  var all = await apiGetBookings();
  bookings = all.filter(function (b) { return b.status == 'Ongoing' && !b.return_record; })
    .sort(function (a, b) { return new Date(a.return_date) - new Date(b.return_date); });
  renderList();
  if (selectedId) renderForm();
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
