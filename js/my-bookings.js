// My Bookings (FR-BKG-05, FR-BKG-06, FR-BKG-07)

var user = requireRole(['customer']);
setupTopbar('bookings');

var bookings = [];
var currentTab = getParam('tab') || 'all';
var selected = null;

var TABS = [
  { key: 'all', label: 'All' },
  { key: 'Approved', label: 'Approved' },
  { key: 'Ongoing', label: 'Ongoing' },
  { key: 'Completed', label: 'Completed' },
  { key: 'closed', label: 'Cancelled / Declined' }
];

function inTab(b, tab) {
  if (tab == 'all') return true;
  if (tab == 'closed') return b.status == 'Cancelled' || b.status == 'Declined';
  return b.status == tab;
}

function timeLeft(iso) {
  var ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'now';
  var h = Math.floor(ms / 3600000);
  var m = Math.floor((ms % 3600000) / 60000);
  return h + 'h ' + m + 'm';
}

function card(b) {
  var pills = statusPill(b.status);
  if (b.rental_status && b.rental_status != b.status) pills += statusPill(b.rental_status);
  if (b.status == 'Approved' || b.status == 'Ongoing') pills += statusPill(b.payment_status);

  var btns = '';
  var notStarted = new Date(b.pickup_date) > new Date();
  if ((b.status == 'Approved' || b.status == 'Ongoing') && b.amount_due > 0) {
    btns += '<a class="btn btn-primary btn-sm" href="pay.html?id=' + b.booking_id + '">Pay ' + peso(b.amount_due, true) + '</a>';
  }
  if (b.agreement_no && (b.status == 'Approved' || b.status == 'Ongoing' || b.status == 'Completed')) {
    btns += '<a class="btn btn-outline btn-sm" href="agreement.html?id=' + b.booking_id + '">Agreement</a>';
  }
  if (b.status == 'Ongoing' || (b.status == 'Approved' && b.payment_status == 'Paid')) {
    btns += '<button class="btn btn-outline btn-sm" data-extend="' + b.booking_id + '">Extend</button>';
  }
  if (b.status == 'Approved' && notStarted) {
    btns += '<button class="btn btn-danger btn-sm" data-cancel="' + b.booking_id + '">Cancel</button>';
  }
  if (b.invoice_no) {
    btns += '<a class="btn btn-outline btn-sm" href="receipt.html?booking=' + b.booking_id + '">Invoice</a>';
  }

  var note = '';
  if (b.pay_deadline) {
    note = '<p class="note deadline">⏱ Pay within ' + timeLeft(b.pay_deadline) + ' or this booking is cancelled automatically.</p>';
  } else if (b.status == 'Declined') {
    note = '<p class="note muted">Declined: ' + esc(b.decline_reason) + '</p>';
  } else if (b.status == 'Cancelled') {
    note = '<p class="note muted">Cancelled: ' + esc(b.cancel_reason) + '</p>';
  } else if (b.rental_status == 'Overdue') {
    note = '<p class="note" style="color:var(--st-red)">This rental is past its return time. Late fees of ' + peso(b.vehicle.late_fee, true) + '/hour apply. Return the car or request an extension.</p>';
  }
  var lastExt = b.extensions.length ? b.extensions[b.extensions.length - 1] : null;
  if (lastExt && !note) {
    note = '<p class="note small muted">Last extension request: ' + lastExt.status + (lastExt.reason ? ' — ' + esc(lastExt.reason) : '') + '</p>';
  }

  var dim = b.status == 'Cancelled' || b.status == 'Declined';

  return '<article class="booking-card' + (dim ? ' dim' : '') + '">' +
    '<div class="thumb"><img src="' + esc(b.vehicle.photo_url) + '" alt=""></div>' +
    '<div>' +
      '<div class="ref">' + esc(b.ref) + '</div>' +
      '<h3>' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' <span class="small muted">· ' + esc(b.vehicle.type) + '</span></h3>' +
      '<p class="dates">' + fmtDateTime(b.pickup_date) + ' → ' + fmtDateTime(b.return_date) + ' · ' + b.days + ' day' + (b.days > 1 ? 's' : '') + '</p>' +
      '<div class="pills">' + pills + '</div>' +
    '</div>' +
    '<div class="side">' +
      '<div><div class="amount">' + peso(b.total_fee) + '</div><div class="small muted">+ ' + peso(b.deposit, true) + ' deposit</div></div>' +
      '<div class="btns">' + btns + '</div>' +
    '</div>' +
    note +
  '</article>';
}

function render() {
  var tabsHtml = '';
  TABS.forEach(function (t) {
    var count = bookings.filter(function (b) { return inTab(b, t.key); }).length;
    tabsHtml += '<button class="tab' + (t.key == currentTab ? ' active' : '') + '" role="tab" aria-selected="' + (t.key == currentTab) + '" data-tab="' + t.key + '">' +
      t.label + '<span class="count">' + count + '</span></button>';
  });
  document.getElementById('tabs').innerHTML = tabsHtml;

  var list = bookings.filter(function (b) { return inTab(b, currentTab); });
  // things that need action first
  list.sort(function (a, b) {
    var rank = { 'Ongoing': 0, 'Approved': 1, 'Completed': 2, 'Cancelled': 3, 'Declined': 3 };
    return rank[a.status] - rank[b.status] || new Date(b.pickup_date) - new Date(a.pickup_date);
  });

  document.getElementById('list').innerHTML = list.length
    ? list.map(card).join('')
    : '<div class="empty"><img src="images/cars/car-hatchback.png" alt="">No bookings here yet.<br><a href="browse-vehicles.html">Browse vehicles</a></div>';
}

async function load() {
  bookings = await apiGetBookings({ userId: user.user_id });
  render();
}

document.getElementById('tabs').addEventListener('click', function (e) {
  var t = e.target.closest('[data-tab]');
  if (!t) return;
  currentTab = t.dataset.tab;
  render();
});

document.getElementById('list').addEventListener('click', function (e) {
  var c = e.target.closest('[data-cancel]');
  var x = e.target.closest('[data-extend]');
  if (c) {
    selected = bookings.filter(function (b) { return b.booking_id == c.dataset.cancel; })[0];
    document.getElementById('cancelText').textContent = selected.ref + ' · ' + selected.vehicle.brand + ' ' + selected.vehicle.model + ', ' + fmtDate(selected.pickup_date) + '. The dates will be released for other renters.';
    document.getElementById('cancelError').textContent = '';
    openModal('cancelModal');
  }
  if (x) {
    selected = bookings.filter(function (b) { return b.booking_id == x.dataset.extend; })[0];
    document.getElementById('extCurrent').textContent = fmtDateTime(selected.return_date);
    var input = document.getElementById('extDate');
    input.min = toInputDateTime(new Date(new Date(selected.return_date).getTime() + 3600000));
    input.value = toInputDateTime(new Date(new Date(selected.return_date).getTime() + 86400000));
    document.getElementById('extError').textContent = '';
    document.getElementById('extResult').innerHTML = '';
    document.getElementById('extSubmit').classList.remove('hidden');
    showExtCost();
    openModal('extendModal');
  }
});

function showExtCost() {
  var v = document.getElementById('extDate').value;
  var el = document.getElementById('extCost');
  if (!v || !selected) { el.textContent = ''; return; }
  var extra = (rentalDays(selected.pickup_date, v) - selected.days) * selected.daily_rate;
  el.textContent = extra > 0 ? 'Extra rental fee: ' + peso(extra) : 'No extra fee for this change.';
}
document.getElementById('extDate').addEventListener('change', showExtCost);

document.getElementById('cancelForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  try {
    await apiCancelBooking(selected.booking_id, document.getElementById('cancelReason').value);
    closeModal('cancelModal');
    toast('Booking ' + selected.ref + ' cancelled.');
    load();
  } catch (error) {
    document.getElementById('cancelError').textContent = error.message;
  }
});

document.getElementById('extendForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var err = document.getElementById('extError');
  err.textContent = '';
  try {
    var res = await apiRequestExtension(selected.booking_id, new Date(document.getElementById('extDate').value).toISOString());
    var ext = res.extension;
    if (ext.status == 'Approved') {
      document.getElementById('extResult').innerHTML = '<div class="notice green"><div><strong>Extension approved</strong>New return: ' + fmtDateTime(ext.new_return) +
        (ext.extra_fee > 0 ? '. Please pay the extra ' + peso(ext.extra_fee) + '. <a href="pay.html?id=' + selected.booking_id + '">Pay now</a>' : '') + '</div></div>';
    } else {
      document.getElementById('extResult').innerHTML = '<div class="notice red"><div><strong>Extension declined</strong>' + esc(ext.reason) + '</div></div>';
    }
    document.getElementById('extSubmit').classList.add('hidden');
    load();
  } catch (error) {
    err.textContent = error.message;
  }
});

load();
