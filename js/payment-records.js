// Payment Records (FR-PAY-04, FR-PAY-10) - staff and admin

requireRole(['staff', 'admin']);
setupSidebar('payments');

var payments = [];
var dueBookings = [];

if (me.role != 'staff') document.getElementById('newCash').classList.add('hidden');

function render() {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var method = document.getElementById('method').value;
  var type = document.getElementById('type').value;
  var status = document.getElementById('status').value;
  var list = payments.filter(function (p) {
    if (method && p.method != method) return false;
    if (type && p.type != type) return false;
    if (status && p.status != status) return false;
    if (q && ((p.receipt_no || '') + ' ' + p.booking_ref + ' ' + p.customer).toLowerCase().indexOf(q) == -1) return false;
    return true;
  });

  var inflow = 0, refunds = 0, online = 0, cash = 0;
  list.forEach(function (p) {
    if (p.status != 'Paid') return;
    if (p.type == 'Deposit Refund') { refunds += p.amount; return; }
    inflow += p.amount;
    if (p.method == 'Cash') cash += p.amount; else online += p.amount;
  });
  document.getElementById('stats').innerHTML =
    '<div class="stat yellow"><div class="label">Collected</div><div class="value">' + peso(inflow, true) + '</div><div class="foot">' + list.length + ' records shown</div></div>' +
    '<div class="stat"><div class="label">Online (PayMongo)</div><div class="value">' + peso(online, true) + '</div></div>' +
    '<div class="stat"><div class="label">Cash</div><div class="value">' + peso(cash, true) + '</div></div>' +
    '<div class="stat"><div class="label">Deposits refunded</div><div class="value">' + peso(refunds, true) + '</div></div>';

  document.getElementById('rows').innerHTML = list.length ? list.map(function (p) {
    return '<tr>' +
      '<td class="nowrap">' + fmtDateTime(p.paid_on) + '</td>' +
      '<td class="nowrap">' + esc(p.receipt_no || '—') + '</td>' +
      '<td class="nowrap">' + esc(p.booking_ref) + '</td>' +
      '<td>' + esc(p.customer) + '</td>' +
      '<td>' + esc(p.type) + '</td>' +
      '<td>' + esc(p.method) + '</td>' +
      '<td class="num">' + (p.type == 'Deposit Refund' ? '− ' : '') + peso(p.amount) + '</td>' +
      '<td>' + statusPill(p.status) + '</td>' +
      '<td class="actions">' + (p.receipt_no ? '<a class="btn btn-outline btn-sm" href="receipt.html?payment=' + p.payment_id + '">Receipt</a>' : '') + '</td>' +
    '</tr>';
  }).join('') : tableMessage(9, 'No payments match.');
}

async function load() {
  payments = await apiGetPayments();
  render();
  var all = await apiGetBookings();
  dueBookings = all.filter(function (b) { return (b.status == 'Approved' || b.status == 'Ongoing') && b.amount_due > 0; });
}

['q', 'method', 'type', 'status'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', render);
});

document.getElementById('newCash').addEventListener('click', function () {
  var sel = document.getElementById('pickBooking');
  sel.innerHTML = dueBookings.length ? dueBookings.map(function (b) {
    return '<option value="' + b.booking_id + '">' + esc(b.ref + ' · ' + b.customer.full_name + ' · ' + peso(b.amount_due) + ' due') + '</option>';
  }).join('') : '<option value="">No bookings with an amount due</option>';
  document.getElementById('pickNext').disabled = !dueBookings.length;
  openModal('pickModal');
});

document.getElementById('pickNext').addEventListener('click', function () {
  var id = document.getElementById('pickBooking').value;
  var b = dueBookings.filter(function (x) { return x.booking_id == id; })[0];
  closeModal('pickModal');
  openCashPayment(b, load);
});

load();
