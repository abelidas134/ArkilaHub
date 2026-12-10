// =========================================================
// admin-common.js - pieces shared by staff and admin screens
//  - booking details pop-up
//  - record cash payment pop-up (FR-PAY-04)
//  - fuel gauge input
// =========================================================

var me = getCurrentUser();

// Add the two pop-ups to the page once
document.body.insertAdjacentHTML('beforeend',
  '<div class="modal-backdrop" id="bookingModal">' +
    '<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="bmTitle">' +
      '<div class="modal-head"><h2 id="bmTitle">Booking</h2><button type="button" class="modal-close" data-close aria-label="Close">×</button></div>' +
      '<div id="bmBody"></div>' +
    '</div>' +
  '</div>' +
  '<div class="modal-backdrop" id="cashModal">' +
    '<form class="modal" id="cashForm" role="dialog" aria-modal="true" aria-labelledby="cashTitle">' +
      '<div class="modal-head"><h2 id="cashTitle">Record cash payment</h2><button type="button" class="modal-close" data-close aria-label="Close">×</button></div>' +
      '<p class="muted" id="cashFor" style="margin-bottom:14px"></p>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="cashType">Payment for</label><select id="cashType"></select></div>' +
        '<div class="field"><label for="cashAmount">Amount received (₱)</label><input type="number" id="cashAmount" min="1" step="0.01"></div>' +
      '</div>' +
      '<p class="form-error" id="cashError"></p>' +
      '<div class="form-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="submit" class="btn btn-primary">Save &amp; issue receipt</button></div>' +
    '</form>' +
  '</div>'
);


// ---------------------------------------------------------
// CASH PAYMENT
// ---------------------------------------------------------
var cashBooking = null;
var cashDone = null;

function sumPayments(b, types) {
  return b.payments.reduce(function (s, p) {
    return s + (p.status == 'Paid' && types.indexOf(p.type) != -1 ? p.amount : 0);
  }, 0);
}

function openCashPayment(b, onDone) {
  cashBooking = b;
  cashDone = onDone;
  var feeLeft = b.total_fee - sumPayments(b, ['Rental Fee', 'Extension Fee']);
  var depLeft = b.deposit - sumPayments(b, ['Security Deposit']);

  var options = '';
  if (depLeft > 0) options += '<option value="Security Deposit" data-amt="' + depLeft + '">Security deposit — ' + peso(depLeft) + ' left</option>';
  if (feeLeft > 0) options += '<option value="' + (sumPayments(b, ['Rental Fee']) > 0 ? 'Extension Fee' : 'Rental Fee') + '" data-amt="' + feeLeft + '">Rental fee — ' + peso(feeLeft) + ' left</option>';
  if (!options) options = '<option value="Rental Fee" data-amt="0">Nothing left to pay</option>';

  var sel = document.getElementById('cashType');
  sel.innerHTML = options;
  document.getElementById('cashAmount').value = sel.selectedOptions[0].dataset.amt;
  document.getElementById('cashFor').textContent = b.ref + ' · ' + b.customer.full_name + ' · ' + b.vehicle.brand + ' ' + b.vehicle.model;
  document.getElementById('cashError').textContent = '';
  openModal('cashModal');
}

document.getElementById('cashType').addEventListener('change', function () {
  document.getElementById('cashAmount').value = this.selectedOptions[0].dataset.amt;
});

document.getElementById('cashForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var amount = Number(document.getElementById('cashAmount').value);
  var err = document.getElementById('cashError');
  if (!(amount > 0)) {
    err.textContent = 'Enter the amount received.';
    return;
  }
  try {
    var p = await apiRecordCashPayment(cashBooking.booking_id, document.getElementById('cashType').value, amount, me.full_name);
    closeModal('cashModal');
    toast('Payment saved. Receipt ' + p.receipt_no + '.');
    if (cashDone) cashDone(p);
  } catch (error) {
    err.textContent = error.message;
  }
});


// ---------------------------------------------------------
// BOOKING DETAILS
// ---------------------------------------------------------
var detailsDone = null;

async function showBookingDetails(id, onChange) {
  detailsDone = onChange;
  var body = document.getElementById('bmBody');
  body.innerHTML = '<p class="empty">Loading…</p>';
  openModal('bookingModal');

  var b = await apiGetBooking(id);
  document.getElementById('bmTitle').textContent = b.ref;

  var pills = statusPill(b.status);
  if (b.rental_status && b.rental_status != b.status) pills += ' ' + statusPill(b.rental_status);
  if (b.status != 'Declined' && b.status != 'Cancelled') pills += ' ' + statusPill(b.payment_status);

  var html = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">' + pills + '</div>';

  if (b.decline_reason) html += '<div class="notice red"><div><strong>Declined</strong>' + esc(b.decline_reason) + '</div></div>';
  if (b.cancel_reason) html += '<div class="notice"><div><strong>Cancelled</strong>' + esc(b.cancel_reason) + '</div></div>';

  html += '<div class="grid-2">' +
    '<dl class="kv">' +
      '<dt>Customer</dt><dd>' + esc(b.customer.full_name) + '</dd>' +
      '<dt>Mobile</dt><dd>' + esc(b.customer.phone || '—') + '</dd>' +
      '<dt>License</dt><dd>' + esc(b.customer.license_no || '—') + '</dd>' +
      '<dt>Vehicle</dt><dd>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' · ' + esc(b.vehicle.plate_no) + '</dd>' +
      '<dt>Passengers</dt><dd>' + b.passengers + '</dd>' +
    '</dl>' +
    '<dl class="kv">' +
      '<dt>Pick-up</dt><dd>' + fmtDateTime(b.pickup_date) + '<br><span class="small muted">' + esc(b.pickup_location) + '</span></dd>' +
      '<dt>Return</dt><dd>' + fmtDateTime(b.return_date) + '<br><span class="small muted">' + esc(b.dropoff_location) + '</span></dd>' +
      '<dt>Rental fee</dt><dd>' + peso(b.total_fee) + '</dd>' +
      '<dt>Deposit</dt><dd>' + peso(b.deposit) + '</dd>' +
      '<dt>Amount due</dt><dd>' + peso(b.amount_due) + '</dd>' +
    '</dl>' +
  '</div>';

  if (b.notes) html += '<p class="small" style="margin-top:12px"><strong>Special request:</strong> ' + esc(b.notes) + '</p>';

  if (b.pickup_record) {
    html += '<h3 class="panel-title" style="margin-top:18px">Pick-up record</h3><p class="small">' + fmtDateTime(b.pickup_record.at) +
      ' · Fuel ' + b.pickup_record.fuel + '/8 · ' + Number(b.pickup_record.mileage).toLocaleString() + ' km · ' + esc(b.pickup_record.condition) + '</p>';
  }
  if (b.return_record) {
    html += '<h3 class="panel-title" style="margin-top:12px">Return record</h3><p class="small">' + fmtDateTime(b.return_record.at) +
      ' · Fuel ' + b.return_record.fuel + '/8 · ' + Number(b.return_record.mileage).toLocaleString() + ' km · ' + esc(b.return_record.condition) +
      (b.return_record.damages ? ' · Damage: ' + esc(b.return_record.damages) : '') + '</p>' +
      '<p class="small">Charges: ' + peso(b.charges.total_charges) + ' · ' + (b.charges.balance_due ? 'Balance due ' + peso(b.charges.balance_due) : 'Refund ' + peso(b.charges.refundable)) + '</p>';
  }

  if (b.payments.length) {
    html += '<h3 class="panel-title" style="margin-top:18px">Payments</h3><div class="table-wrap"><table class="data"><tbody>' +
      b.payments.map(function (p) {
        return '<tr><td>' + fmtDate(p.paid_on) + '</td><td>' + esc(p.type) + '</td><td>' + esc(p.method) + '</td><td class="num">' + peso(p.amount) + '</td><td>' + statusPill(p.status) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // actions
  var actions = '';
  if (b.agreement_no && b.status != 'Declined') actions += '<a class="btn btn-outline btn-sm" href="agreement.html?id=' + b.booking_id + '">Agreement</a>';
  if (b.invoice_no) actions += '<a class="btn btn-outline btn-sm" href="receipt.html?booking=' + b.booking_id + '">Invoice</a>';
  actions += '<a class="btn btn-outline btn-sm" href="rental-history.html?user=' + b.user_id + '">Customer history</a>';
  if (me.role == 'staff' && (b.status == 'Approved' || b.status == 'Ongoing') && b.amount_due > 0) {
    actions += '<button class="btn btn-outline btn-sm" id="bmCash">Record cash payment</button>';
  }
  if (me.role == 'staff' && b.status == 'Approved') actions += '<a class="btn btn-primary btn-sm" href="record-pickup.html?id=' + b.booking_id + '">Record pickup</a>';
  if (me.role == 'staff' && b.status == 'Ongoing') actions += '<a class="btn btn-primary btn-sm" href="record-return.html?id=' + b.booking_id + '">Record return</a>';
  if (b.status == 'Approved') actions += '<button class="btn btn-danger btn-sm" id="bmCancel">Cancel booking</button>';

  html += '<div class="form-actions" style="flex-wrap:wrap">' + actions + '</div>';

  // cancel on behalf of the customer (FR-BKG-08)
  html += '<form id="bmCancelForm" class="hidden" style="margin-top:14px">' +
    '<div class="field"><label for="bmReason">Reason for cancelling (shown to the customer)</label><input type="text" id="bmReason" placeholder="e.g. Customer called to cancel"></div>' +
    '<p class="form-error" id="bmError"></p>' +
    '<div class="form-actions"><button type="submit" class="btn btn-danger">Confirm cancellation</button></div></form>';

  body.innerHTML = html;

  var cashBtn = document.getElementById('bmCash');
  if (cashBtn) cashBtn.addEventListener('click', function () {
    closeModal('bookingModal');
    openCashPayment(b, function () { if (detailsDone) detailsDone(); });
  });

  var cancelBtn = document.getElementById('bmCancel');
  if (cancelBtn) cancelBtn.addEventListener('click', function () {
    document.getElementById('bmCancelForm').classList.remove('hidden');
    document.getElementById('bmReason').focus();
  });

  document.getElementById('bmCancelForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var reason = document.getElementById('bmReason').value.trim();
    if (!reason) {
      document.getElementById('bmError').textContent = 'Please give a reason.';
      return;
    }
    try {
      await apiCancelBooking(b.booking_id, reason, true);
      closeModal('bookingModal');
      toast(b.ref + ' cancelled.');
      if (detailsDone) detailsDone();
    } catch (error) {
      document.getElementById('bmError').textContent = error.message;
    }
  });
}


// ---------------------------------------------------------
// FUEL GAUGE (0 to 8 eighths)
// ---------------------------------------------------------
function fuelGauge(container, name, value) {
  var html = '<div class="fuel" role="radiogroup" aria-label="Fuel level">';
  for (var i = 1; i <= 8; i++) {
    html += '<label title="' + i + '/8"><input type="radio" name="' + name + '" value="' + i + '"' + (i == value ? ' checked' : '') + '><span></span></label>';
  }
  html += '<span class="fuel-value"></span></div><div class="fuel-ends"><span>E</span><span>½</span><span>F</span></div>';
  container.innerHTML = html;

  function paint() {
    var checked = container.querySelector('input:checked');
    var v = checked ? Number(checked.value) : 0;
    container.querySelectorAll('label').forEach(function (l, idx) {
      l.classList.toggle('on', idx < v);
    });
    container.querySelector('.fuel-value').textContent = v + '/8';
  }
  container.addEventListener('change', paint);
  paint();
}

function fuelValue(name) {
  var c = document.querySelector('input[name="' + name + '"]:checked');
  return c ? Number(c.value) : 0;
}

// Vehicle name + picture for tables
function vehCell(v) {
  return '<div class="veh-cell"><img src="' + esc(v.photo_url) + '" alt=""><div><strong>' + esc(v.brand + ' ' + v.model) + '</strong><span class="small muted">' + esc(v.plate_no) + ' · ' + esc(v.type) + '</span></div></div>';
}
