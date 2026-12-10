// My Payments - receipts and invoices (FR-PAY-10)

var user = requireRole(['customer']);
setupTopbar('payments');

async function load() {
  var payments = await apiGetPayments({ userId: user.user_id });
  var bookings = await apiGetBookings({ userId: user.user_id });

  var paid = 0, refunded = 0;
  payments.forEach(function (p) {
    if (p.status != 'Paid') return;
    if (p.type == 'Deposit Refund') refunded += p.amount; else paid += p.amount;
  });
  var dueNow = bookings.reduce(function (s, b) {
    return s + ((b.status == 'Approved' || b.status == 'Ongoing') ? b.amount_due : 0);
  }, 0);

  document.getElementById('stats').innerHTML =
    '<div class="stat yellow"><div class="label">Total paid</div><div class="value">' + peso(paid, true) + '</div></div>' +
    '<div class="stat"><div class="label">Deposits refunded</div><div class="value">' + peso(refunded, true) + '</div></div>' +
    '<div class="stat' + (dueNow > 0 ? ' maroon' : '') + '"><div class="label">Amount due</div><div class="value">' + peso(dueNow, true) + '</div>' +
      (dueNow > 0 ? '<div class="foot"><a href="my-bookings.html" style="color:var(--yellow)">Pay now →</a></div>' : '') + '</div>';

  document.getElementById('payRows').innerHTML = payments.length ? payments.map(function (p) {
    return '<tr>' +
      '<td>' + fmtDate(p.paid_on) + '</td>' +
      '<td>' + esc(p.receipt_no || '—') + '</td>' +
      '<td>' + esc(p.booking_ref) + '<div class="small muted">' + esc(p.vehicle) + '</div></td>' +
      '<td>' + esc(p.type) + '</td>' +
      '<td>' + esc(p.method) + '</td>' +
      '<td class="num">' + (p.type == 'Deposit Refund' ? '+ ' : '') + peso(p.amount) + '</td>' +
      '<td>' + statusPill(p.status) + '</td>' +
      '<td class="actions">' + (p.receipt_no ? '<a class="btn btn-outline btn-sm" href="receipt.html?payment=' + p.payment_id + '">Receipt</a>' : '') + '</td>' +
    '</tr>';
  }).join('') : tableMessage(8, 'No payments yet.');

  var invoiced = bookings.filter(function (b) { return b.invoice_no; });
  document.getElementById('invRows').innerHTML = invoiced.length ? invoiced.map(function (b) {
    return '<tr><td>' + esc(b.invoice_no) + '</td><td>' + esc(b.ref) + '</td>' +
      '<td>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '</td>' +
      '<td>' + fmtDate(b.return_record.at) + '</td>' +
      '<td class="num">' + peso(b.total_fee + b.charges.total_charges) + '</td>' +
      '<td class="actions"><a class="btn btn-outline btn-sm" href="receipt.html?booking=' + b.booking_id + '">Invoice</a></td></tr>';
  }).join('') : tableMessage(6, 'Invoices appear here after you return a car.');
}

load();
