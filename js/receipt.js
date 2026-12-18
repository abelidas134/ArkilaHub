// Receipt (one payment) or Invoice (one finished rental) - FR-PAY-09
//   receipt.html?payment=12   or   receipt.html?booking=5

var user = requireRole(['customer', 'staff', 'admin']);
setupTopbar('payments');
document.getElementById('backBtn').innerHTML = backButton(user.role == 'customer' ? 'my-payments.html' : 'payment-records.html');

function header(title, no, date) {
  return '<header class="doc-head">' +
    '<div class="doc-brand"><img src="images/logo.svg" alt=""><div><strong>ARKILAHUB</strong><span>Vehicle Rental Management</span></div></div>' +
    '<div class="doc-title"><h1>' + title + '</h1><div class="no">' + esc(no) + '</div><div class="small">' + fmtDateTime(date) + '</div></div>' +
  '</header>';
}

async function showReceipt(paymentId) {
  var payments = await apiGetPayments(user.role == 'customer' ? { userId: user.user_id } : {});
  var p = payments.filter(function (x) { return x.payment_id == paymentId; })[0];
  if (!p) throw new Error('Receipt not found.');
  if (!p.receipt_no) throw new Error('Failed payments have no receipt.');
  document.title = p.receipt_no + ' | ArkilaHub';
  var refund = p.type == 'Deposit Refund';

  return header(refund ? 'REFUND SLIP' : 'OFFICIAL RECEIPT', p.receipt_no, p.paid_on) +
    '<div class="grid-2">' +
      '<div><h3>' + (refund ? 'Paid to' : 'Received from') + '</h3><p><strong>' + esc(p.customer) + '</strong></p></div>' +
      '<div><h3>For</h3><p>Booking ' + esc(p.booking_ref) + '<br>' + esc(p.vehicle) + '</p></div>' +
    '</div>' +
    '<h3>Details</h3>' +
    '<div class="table-wrap"><table class="data"><thead><tr><th>Description</th><th>Method</th><th class="num">Amount</th></tr></thead><tbody>' +
      '<tr><td>' + esc(p.type) + '</td><td>' + esc(p.method) + '</td><td class="num">' + peso(p.amount) + '</td></tr>' +
    '</tbody><tfoot><tr><td colspan="2">Total ' + (refund ? 'refunded' : 'paid') + '</td><td class="num">' + peso(p.amount) + '</td></tr></tfoot></table></div>' +
    '<p class="small muted" style="margin-top:24px">' + (p.method == 'Cash' ? 'Cash payment recorded by ArkilaHub staff.' : 'Paid online through PayMongo (' + esc(p.method) + ').') + ' Keep this receipt for your records.</p>';
}

async function showInvoice(bookingId) {
  var b = await apiGetBooking(bookingId);
  if (user.role == 'customer' && b.user_id != user.user_id) throw new Error('Invoice not found.');
  if (!b.invoice_no) throw new Error('The invoice is made when the car is returned.');
  document.title = b.invoice_no + ' | ArkilaHub';
  var c = b.charges;
  var rr = b.return_record;
  var pr = b.pickup_record;

  var lines = '<tr><td>Rental fee — ' + b.days + ' day(s) × ' + peso(b.daily_rate) + '</td><td class="num">' + peso(b.total_fee) + '</td></tr>';
  if (c.late_fee) lines += '<tr><td>Late return — ' + c.late_hours + ' hour(s)</td><td class="num">' + peso(c.late_fee) + '</td></tr>';
  if (c.fuel_charge) lines += '<tr><td>Fuel — ' + c.missing_fuel + '/8 tank missing</td><td class="num">' + peso(c.fuel_charge) + '</td></tr>';
  if (c.damage_charge) lines += '<tr><td>Damage — ' + esc(rr.damages) + '</td><td class="num">' + peso(c.damage_charge) + '</td></tr>';

  return header('INVOICE', b.invoice_no, rr.at) +
    '<div class="grid-2">' +
      '<div><h3>Bill to</h3><p><strong>' + esc(b.customer.full_name) + '</strong><br>' + esc(b.customer.email) + '<br>' + esc(b.customer.phone || '') + '</p></div>' +
      '<div><h3>Rental</h3><dl class="kv">' +
        '<dt>Booking</dt><dd>' + esc(b.ref) + '</dd>' +
        '<dt>Agreement</dt><dd>' + esc(b.agreement_no) + '</dd>' +
        '<dt>Vehicle</dt><dd>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' (' + esc(b.vehicle.plate_no) + ')</dd>' +
        '<dt>Picked up</dt><dd>' + fmtDateTime(pr ? pr.at : b.pickup_date) + '</dd>' +
        '<dt>Returned</dt><dd>' + fmtDateTime(rr.at) + '</dd>' +
        '<dt>Mileage</dt><dd>' + (pr ? (rr.mileage - pr.mileage).toLocaleString() + ' km' : '—') + '</dd>' +
      '</dl></div>' +
    '</div>' +
    '<h3>Charges</h3>' +
    '<div class="table-wrap"><table class="data"><tbody>' + lines + '</tbody>' +
    '<tfoot><tr><td>Total</td><td class="num">' + peso(b.total_fee + c.total_charges) + '</td></tr></tfoot></table></div>' +
    '<h3>Security deposit</h3>' +
    '<div class="table-wrap"><table class="data"><tbody>' +
      '<tr><td>Deposit paid</td><td class="num">' + peso(b.deposit) + '</td></tr>' +
      '<tr><td>Less charges on return</td><td class="num">− ' + peso(c.total_charges) + '</td></tr>' +
      (c.unpaid_fee ? '<tr><td>Less rental fee not paid before pick-up</td><td class="num">− ' + peso(c.unpaid_fee) + '</td></tr>' : '') +
    '</tbody><tfoot><tr><td>' + (c.balance_due > 0 ? 'Balance due from renter' : 'Refunded to renter') + '</td><td class="num">' + peso(c.balance_due > 0 ? c.balance_due : c.refundable) + '</td></tr></tfoot></table></div>';
}

async function load() {
  var doc = document.getElementById('doc');
  try {
    doc.innerHTML = getParam('payment') ? await showReceipt(getParam('payment')) : await showInvoice(getParam('booking'));
  } catch (error) {
    doc.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
  }
}

load();
