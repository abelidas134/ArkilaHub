// Rental History (FR-ACC-06)
// Customers see their own. Staff and admin can pick any customer.

var user = requireRole(['customer', 'staff', 'admin']);
setupTopbar('history');

var viewingId = user.role == 'customer' ? user.user_id : Number(getParam('user')) || null;

async function setupPicker() {
  if (user.role == 'customer') return;
  var customers = await apiGetUsers('customer');
  var sel = document.getElementById('customerSel');
  sel.innerHTML = customers.map(function (c) {
    return '<option value="' + c.user_id + '">' + esc(c.full_name) + ' — ' + esc(c.email) + '</option>';
  }).join('');
  if (!viewingId) viewingId = customers[0].user_id;
  sel.value = viewingId;
  document.getElementById('customerPicker').classList.remove('hidden');
  sel.addEventListener('change', function () {
    viewingId = Number(sel.value);
    history.replaceState(null, '', '?user=' + viewingId);
    load();
  });
}

async function load() {
  var list = await apiGetRentalHistory(viewingId);
  if (user.role != 'customer') {
    var name = document.getElementById('customerSel').selectedOptions[0].textContent.split(' — ')[0];
    document.getElementById('sub').textContent = 'Rental history of ' + name + '.';
  }

  var done = list.filter(function (b) { return b.status == 'Completed'; });
  var spent = done.reduce(function (s, b) { return s + b.total_fee + (b.charges ? b.charges.total_charges : 0); }, 0);
  var days = done.reduce(function (s, b) { return s + b.days; }, 0);

  document.getElementById('stats').innerHTML =
    '<div class="stat yellow"><div class="label">Completed rentals</div><div class="value">' + done.length + '</div></div>' +
    '<div class="stat"><div class="label">Days on the road</div><div class="value">' + days + '</div></div>' +
    '<div class="stat"><div class="label">Total spent</div><div class="value">' + peso(spent, true) + '</div></div>';

  document.getElementById('rows').innerHTML = list.length ? list.map(function (b) {
    var total = b.total_fee + (b.charges ? b.charges.total_charges : 0);
    var link = b.invoice_no ? '<a class="btn btn-outline btn-sm" href="receipt.html?booking=' + b.booking_id + '">Invoice</a>'
      : (b.agreement_no && b.status != 'Cancelled' ? '<a class="btn btn-outline btn-sm" href="agreement.html?id=' + b.booking_id + '">Agreement</a>' : '');
    return '<tr>' +
      '<td><strong>' + esc(b.ref) + '</strong></td>' +
      '<td>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '<div class="small muted">' + esc(b.vehicle.type) + '</div></td>' +
      '<td>' + fmtDateTime(b.pickup_date) + '</td>' +
      '<td>' + fmtDateTime(b.return_date) + '</td>' +
      '<td>' + statusPill(b.rental_status == 'Overdue' ? 'Overdue' : b.status) + '</td>' +
      '<td class="num">' + peso(total) + '</td>' +
      '<td class="actions">' + link + '</td></tr>';
  }).join('') : tableMessage(7, 'No rentals yet.');
}

setupPicker().then(load);
