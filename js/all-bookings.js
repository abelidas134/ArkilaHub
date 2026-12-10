// All Bookings (FR-BKG-08) - staff and admin

requireRole(['staff', 'admin']);
setupSidebar('bookings');

var all = [];

function matches(b) {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var st = document.getElementById('status').value;
  var pay = document.getElementById('payment').value;
  var from = document.getElementById('from').value;
  var to = document.getElementById('to').value;

  if (q) {
    var text = (b.ref + ' ' + b.customer.full_name + ' ' + b.customer.email + ' ' + b.vehicle.brand + ' ' + b.vehicle.model + ' ' + b.vehicle.plate_no).toLowerCase();
    if (text.indexOf(q) == -1) return false;
  }
  if (st == 'Overdue' && b.rental_status != 'Overdue') return false;
  if (st && st != 'Overdue' && b.status != st) return false;
  if (pay && (b.payment_status != pay || b.status == 'Declined' || b.status == 'Cancelled')) return false;
  if (from && new Date(b.pickup_date) < new Date(from + 'T00:00')) return false;
  if (to && new Date(b.pickup_date) > new Date(to + 'T23:59')) return false;
  return true;
}

function render() {
  var list = all.filter(matches);
  document.getElementById('count').textContent = list.length + ' of ' + all.length + ' bookings';
  document.getElementById('rows').innerHTML = list.length ? list.map(function (b) {
    var st = statusPill(b.status);
    if (b.rental_status == 'Overdue') st += ' ' + statusPill('Overdue');
    var pay = (b.status == 'Declined' || b.status == 'Cancelled') ? '<span class="muted">—</span>' : statusPill(b.payment_status);
    return '<tr>' +
      '<td><strong>' + esc(b.ref) + '</strong><div class="small muted">' + fmtDate(b.created_at) + '</div></td>' +
      '<td>' + esc(b.customer.full_name) + '<div class="small muted">' + esc(b.customer.phone || '') + '</div></td>' +
      '<td>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + '<div class="small muted">' + esc(b.vehicle.plate_no) + '</div></td>' +
      '<td class="nowrap">' + fmtDateTime(b.pickup_date) + '</td>' +
      '<td class="nowrap">' + fmtDateTime(b.return_date) + '</td>' +
      '<td>' + st + '</td>' +
      '<td>' + pay + '</td>' +
      '<td class="num">' + peso(b.total_fee) + '</td>' +
      '<td class="actions"><button class="btn btn-outline btn-sm" data-id="' + b.booking_id + '">View</button></td>' +
    '</tr>';
  }).join('') : tableMessage(9, 'No bookings match your search.');
}

async function load() {
  all = await apiGetBookings();
  render();
}

['q', 'status', 'payment', 'from', 'to'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', render);
});

document.getElementById('rows').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-id]');
  if (btn) showBookingDetails(btn.dataset.id, load);
});

// open a booking straight from a link: all-bookings.html?q=BK-2026-00001
if (getParam('q')) document.getElementById('q').value = getParam('q');
if (getParam('status')) document.getElementById('status').value = getParam('status');

load();
