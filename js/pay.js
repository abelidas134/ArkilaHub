// Pay Online (FR-PAY-03)
// The back-end creates a PayMongo checkout and returns its URL.
// In the demo we pretend the checkout happened and show the result here.

var user = requireRole(['customer']);
setupTopbar('bookings');
document.getElementById('backBtn').innerHTML = backButton('my-bookings.html');

var bookingId = getParam('id');
var area = document.getElementById('payArea');
var booking = null;

var METHODS = [
  { key: 'GCash', color: '#0b6cf0', short: 'G' },
  { key: 'Maya', color: '#1c9c5a', short: 'M' },
  { key: 'Card', color: '#451010', short: '💳' }
];

function summary(b) {
  var rows = '<dt>Booking</dt><dd>' + esc(b.ref) + '</dd>' +
    '<dt>Vehicle</dt><dd>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '</dd>' +
    '<dt>Pick-up</dt><dd>' + fmtDateTime(b.pickup_date) + '</dd>' +
    '<dt>Return</dt><dd>' + fmtDateTime(b.return_date) + '</dd>' +
    '<dt>' + peso(b.daily_rate, true) + ' × ' + b.days + ' day(s)</dt><dd>' + peso(b.total_fee) + '</dd>' +
    '<dt>Security deposit</dt><dd>' + peso(b.deposit) + '</dd>';
  if (b.paid_amount > 0) rows += '<dt>Already paid</dt><dd>− ' + peso(b.paid_amount) + '</dd>';
  rows += '<dt class="total">Amount due</dt><dd class="total">' + peso(b.amount_due) + '</dd>';
  return '<aside class="panel"><h2 class="panel-title">Summary</h2>' +
    '<img src="' + esc(b.vehicle.photo_url) + '" alt="" style="width:70%;margin:0 auto 14px">' +
    '<dl class="kv">' + rows + '</dl></aside>';
}

function payForm(b, errorText) {
  var methods = METHODS.map(function (m, i) {
    return '<label class="method"><input type="radio" name="method" value="' + m.key + '"' + (i == 0 ? ' checked' : '') + '>' +
      '<span><i style="background:' + m.color + '">' + m.short + '</i>' + m.key + '</span></label>';
  }).join('');

  var deadline = b.pay_deadline
    ? '<div class="notice"><div><strong>Pay before ' + fmtDateTime(b.pay_deadline) + '</strong>Unpaid bookings are cancelled automatically 24 hours after approval.</div></div>'
    : '';
  var err = errorText
    ? '<div class="notice red" role="alert"><div><strong>Payment failed</strong>' + esc(errorText) + '</div></div>'
    : '';

  return '<section class="panel">' + deadline + err +
    '<h2 class="panel-title">Choose a payment method</h2>' +
    '<form id="payForm">' +
      '<div class="methods">' + methods + '</div>' +
      '<p class="paymongo-note">🔒 You will finish paying on the secure PayMongo page. ArkilaHub never stores card details.</p>' +
      (USE_MOCK ? '<label class="check small" style="margin-top:14px"><input type="checkbox" id="simFail"> Demo: make this payment fail</label>' : '') +
      '<div class="form-actions"><button type="submit" class="btn btn-primary btn-block" style="height:50px;font-size:16px">' +
        (errorText ? 'Try again — ' : 'Pay ') + peso(b.amount_due) + '</button></div>' +
    '</form></section>';
}

function render(errorText) {
  area.innerHTML = payForm(booking, errorText) + summary(booking);
  document.getElementById('payForm').addEventListener('submit', submitPayment);
}

async function submitPayment(e) {
  e.preventDefault();
  var method = document.querySelector('input[name="method"]:checked').value;
  var simFail = document.getElementById('simFail');
  area.innerHTML = '<section class="panel processing"><div class="spinner"></div><h2 class="panel-title">Connecting to PayMongo…</h2><p class="muted">Please don\'t close this page.</p></section>' + summary(booking);

  try {
    // the real back-end returns { checkout_url } and we go there:
    //   var res = await apiPayOnline(...); window.location.href = res.checkout_url;
    await new Promise(function (r) { setTimeout(r, 900); });
    var res = await apiPayOnline(booking.booking_id, method, simFail && simFail.checked);
    if (res.checkout_url) {
      // real back-end: remember the session, then go to the PayMongo page
      sessionStorage.setItem('pmSession', res.session_id);
      window.location.href = res.checkout_url;
      return;
    }
    showSuccess(res);
  } catch (error) {
    render(error.message);
  }
}

function showSuccess(res) {
  var b = res.booking;
  var receipts = res.payments.map(function (p) {
    return '<li><span>' + esc(p.type) + ' · ' + esc(p.receipt_no) + '</span><a href="receipt.html?payment=' + p.payment_id + '">' + peso(p.amount) + ' ↗</a></li>';
  }).join('');
  area.innerHTML = '<section class="panel result" style="grid-column:1/-1;max-width:560px;margin:0 auto">' +
    '<div class="result-icon ok">✓</div>' +
    '<h2>PAYMENT RECEIVED</h2>' +
    '<p>Thank you! ' + esc(b.ref) + ' is now paid.</p>' +
    '<ul class="schedule" style="margin:18px 0;text-align:left">' + receipts + '</ul>' +
    '<p class="small muted">Bring your driver\'s license on ' + fmtDateTime(b.pickup_date) + ' at ' + esc(b.pickup_location) + '.</p>' +
    '<div class="form-actions">' +
      '<a href="agreement.html?id=' + b.booking_id + '" class="btn btn-outline">View agreement</a>' +
      '<a href="my-bookings.html" class="btn btn-primary">My bookings</a>' +
    '</div></section>';
}

async function load() {
  try {
    // PayMongo sent the customer back (?paid=1): ask the back-end to confirm the payment
    if (getParam('paid') && !USE_MOCK) {
      var back = await apiVerifyPayment(bookingId, sessionStorage.getItem('pmSession'));
      sessionStorage.removeItem('pmSession');
      booking = back.booking;
      showSuccess(back);
      return;
    }
    booking = await apiGetBooking(bookingId);
    if (booking.user_id != user.user_id) throw new Error('Booking not found.');
    if (booking.amount_due <= 0) {
      area.innerHTML = '<section class="panel result" style="grid-column:1/-1"><div class="result-icon ok">✓</div><h2>ALREADY PAID</h2><p>Nothing left to pay for ' + esc(booking.ref) + '.</p><div class="form-actions"><a class="btn btn-primary" href="my-bookings.html">My bookings</a></div></section>';
      return;
    }
    if (booking.status != 'Approved' && booking.status != 'Ongoing') {
      area.innerHTML = '<p class="empty">This booking is ' + esc(booking.status.toLowerCase()) + ' and cannot be paid. <a href="my-bookings.html">Back to my bookings</a></p>';
      return;
    }
    render();
  } catch (error) {
    area.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
  }
}

load();
