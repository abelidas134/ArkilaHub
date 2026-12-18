// Manage Accounts (FR-ACC-04) - admin
//  Staff:     create, deactivate, reactivate, reset password
//  Customers: view, search, deactivate, reactivate, view rental history

requireRole(['admin']);
setupSidebar('accounts');

var role = getParam('tab') == 'customer' ? 'customer' : 'staff';
var accounts = [];
var pending = null;   // the action waiting for "confirm"

function render() {
  document.querySelectorAll('#tabs .tab').forEach(function (t) {
    t.classList.toggle('active', t.dataset.role == role);
    t.setAttribute('aria-selected', t.dataset.role == role);
  });
  document.getElementById('addStaff').classList.toggle('hidden', role != 'staff');

  document.getElementById('head').innerHTML = role == 'staff'
    ? '<tr><th>Name</th><th>Email</th><th>Mobile</th><th>Created</th><th>Status</th><th></th></tr>'
    : '<tr><th>Name</th><th>Email</th><th>Mobile</th><th>License No.</th><th class="num">Bookings</th><th>Status</th><th></th></tr>';

  var q = document.getElementById('q').value.trim().toLowerCase();
  var st = document.getElementById('status').value;
  var list = accounts.filter(function (a) {
    if (st && a.status != st) return false;
    if (q && (a.full_name + ' ' + a.email + ' ' + (a.phone || '')).toLowerCase().indexOf(q) == -1) return false;
    return true;
  });

  var cols = role == 'staff' ? 6 : 7;
  document.getElementById('count').textContent = list.length + ' of ' + accounts.length + ' ' + (role == 'staff' ? 'staff' : 'customers');
  document.getElementById('rows').innerHTML = list.length ? list.map(function (a) {
    var actions = '';
    if (a.is_active && !a.locked) {
      actions += '<button class="btn btn-danger btn-sm" data-act="deactivate" data-id="' + a.user_id + '">Deactivate</button>';
    } else {
      actions += '<button class="btn btn-outline btn-sm" data-act="reactivate" data-id="' + a.user_id + '">Reactivate</button>';
    }
    if (role == 'staff') {
      actions += '<button class="btn btn-outline btn-sm" data-act="reset" data-id="' + a.user_id + '">Reset password</button>';
    } else {
      actions += '<a class="btn btn-outline btn-sm" href="rental-history.html?user=' + a.user_id + '">History</a>';
    }

    var cells = '<td><strong>' + esc(a.full_name) + '</strong></td>' +
      '<td>' + esc(a.email) + '</td>' +
      '<td class="nowrap">' + esc(a.phone || '—') + '</td>';
    if (role == 'staff') {
      cells += '<td class="nowrap">' + fmtDate(a.created_at) + '</td>';
    } else {
      cells += '<td class="nowrap">' + esc(a.license_no || '—') + '</td><td class="num">' + (a.bookings || 0) + '</td>';
    }
    cells += '<td>' + statusPill(a.status) + '</td><td class="actions">' + actions + '</td>';
    return '<tr>' + cells + '</tr>';
  }).join('') : tableMessage(cols, 'No accounts match.');
}

async function load() {
  try {
    accounts = await apiGetUsers(role);
    render();
  } catch (error) {
    document.getElementById('rows').innerHTML = tableMessage(7, esc(error.message));
  }
}

document.getElementById('tabs').addEventListener('click', function (e) {
  var t = e.target.closest('[data-role]');
  if (!t) return;
  role = t.dataset.role;
  history.replaceState(null, '', '?tab=' + role);
  document.getElementById('q').value = '';
  document.getElementById('status').value = '';
  load();
});
document.getElementById('q').addEventListener('input', render);
document.getElementById('status').addEventListener('change', render);

// ---- deactivate / reactivate / reset ----
document.getElementById('rows').addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]');
  if (!b) return;
  var a = accounts.filter(function (x) { return x.user_id == b.dataset.id; })[0];
  var act = b.dataset.act;
  pending = { act: act, account: a };

  var title = { deactivate: 'Deactivate account?', reactivate: 'Reactivate account?', reset: 'Reset password?' }[act];
  var text = {
    deactivate: a.full_name + ' will not be able to log in until the account is reactivated.',
    reactivate: a.full_name + ' will be able to log in again. A locked account is also unlocked.',
    reset: 'A new temporary password will be made for ' + a.full_name + '. The old password will stop working.'
  }[act];
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmText').textContent = text;
  document.getElementById('confirmError').textContent = '';
  var btn = document.getElementById('confirmBtn');
  btn.textContent = { deactivate: 'Deactivate', reactivate: 'Reactivate', reset: 'Reset password' }[act];
  btn.className = 'btn ' + (act == 'deactivate' ? 'btn-danger' : 'btn-primary');
  openModal('confirmModal');
});

document.getElementById('confirmBtn').addEventListener('click', async function () {
  if (!pending) return;
  var a = pending.account;
  try {
    if (pending.act == 'reset') {
      var res = await apiAdminResetPassword(a.user_id);
      closeModal('confirmModal');
      showTemp('PASSWORD RESET', 'New temporary password for ' + a.full_name + ':', res.temp_password);
    } else {
      await apiSetUserActive(a.user_id, pending.act == 'reactivate');
      closeModal('confirmModal');
      toast(a.full_name + (pending.act == 'reactivate' ? ' reactivated.' : ' deactivated.'));
    }
    pending = null;
    load();
  } catch (error) {
    document.getElementById('confirmError').textContent = error.message;
  }
});

// ---- add staff ----
document.getElementById('addStaff').addEventListener('click', function () {
  document.getElementById('staffForm').reset();
  document.getElementById('staffError').textContent = '';
  openModal('staffModal');
  document.getElementById('s_first').focus();
});

document.getElementById('staffForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var d = formData(this);
  var err = document.getElementById('staffError');
  err.textContent = '';
  if (!d.first_name || !d.last_name || !d.email || !d.phone) {
    err.textContent = 'Please fill in all fields.';
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(d.email)) {
    err.textContent = 'Please enter a valid email address.';
    return;
  }
  try {
    var res = await apiCreateStaff(d);
    closeModal('staffModal');
    showTemp('STAFF ACCOUNT CREATED', d.first_name + ' ' + d.last_name + ' can log in with ' + d.email + ' and this temporary password:', res.temp_password);
    load();
  } catch (error) {
    err.textContent = error.message;
  }
});

function showTemp(title, text, pw) {
  document.getElementById('tempTitle').textContent = title;
  document.getElementById('tempText').textContent = text;
  document.getElementById('tempPw').textContent = pw;
  openModal('tempModal');
}

document.getElementById('copyPw').addEventListener('click', function () {
  var pw = document.getElementById('tempPw').textContent;
  if (navigator.clipboard) navigator.clipboard.writeText(pw).then(function () { toast('Copied.'); });
});

load();
