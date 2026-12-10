// My Profile (FR-ACC-05) - design page 11

var user = requireRole(['customer']);
setupTopbar('');

var me = null;

// ---- tabs ----
document.querySelectorAll('.profile-tab').forEach(function (tab) {
  tab.addEventListener('click', function () {
    document.querySelectorAll('.profile-tab').forEach(function (t) { t.classList.toggle('active', t == tab); });
    document.querySelectorAll('.tab-pane').forEach(function (p) {
      p.classList.toggle('hidden', p.dataset.pane != tab.dataset.tab);
    });
  });
});

// ---- address dropdowns ----
async function fill(id, level, a, b, c, value) {
  var list = await apiGetAddressOptions(level, a, b, c);
  var sel = document.getElementById(id);
  sel.innerHTML = '<option value="">Select</option>' + list.map(function (x) {
    return '<option' + (x == value ? ' selected' : '') + '>' + esc(x) + '</option>';
  }).join('');
}

async function fillAddress(addr) {
  addr = addr || {};
  await fill('region', 'region', null, null, null, addr.region);
  await fill('province', 'province', addr.region, null, null, addr.province);
  await fill('city', 'city', addr.region, addr.province, null, addr.city);
  await fill('barangay', 'barangay', addr.region, addr.province, addr.city, addr.barangay);
  document.getElementById('street').value = addr.street || '';
}

['region', 'province', 'city'].forEach(function (id) {
  document.getElementById(id).addEventListener('change', function () {
    var r = document.getElementById('region').value;
    var p = id == 'region' ? '' : document.getElementById('province').value;
    var c = id == 'city' ? document.getElementById('city').value : '';
    fillAddress({ region: r, province: p, city: c, street: document.getElementById('street').value });
  });
});

function showMe() {
  document.getElementById('profileName').textContent = me.full_name;
  document.getElementById('avatar').textContent = me.first_name[0] + me.last_name[0];
  document.getElementById('memberSince').textContent = 'Member since ' + fmtDate(me.created_at) + ' · ' + me.email;
  document.getElementById('first_name').value = me.first_name;
  document.getElementById('last_name').value = me.last_name;
  document.getElementById('p_email').value = me.email;
  document.getElementById('p_phone').value = me.phone || '';
  document.getElementById('license_no').value = me.license_no || '';
  document.getElementById('license_expiry').value = me.license_expiry || '';
}

async function save(form, changes) {
  var err = form.querySelector('.form-error');
  err.textContent = '';
  try {
    me = await apiUpdateProfile(user.user_id, changes);
    // keep the name in the top bar up to date
    var session = getCurrentUser();
    session.full_name = me.full_name;
    session.email = me.email;
    saveSession(session);
    setupTopbar('');
    showMe();
    toast('Saved.');
  } catch (error) {
    err.textContent = error.message;
  }
}

document.getElementById('pane-personal').addEventListener('submit', function (e) {
  e.preventDefault();
  var d = formData(this);
  if (!d.first_name || !d.last_name || !d.email || !d.phone) {
    this.querySelector('.form-error').textContent = 'Please fill in all fields.';
    return;
  }
  save(this, d);
});

document.getElementById('pane-address').addEventListener('submit', function (e) {
  e.preventDefault();
  var d = formData(this);
  if (!d.region || !d.province || !d.city || !d.barangay || !d.street) {
    this.querySelector('.form-error').textContent = 'Please complete your address.';
    return;
  }
  save(this, { address: d });
});

document.getElementById('pane-license').addEventListener('submit', function (e) {
  e.preventDefault();
  var d = formData(this);
  if (!d.license_no || !d.license_expiry) {
    this.querySelector('.form-error').textContent = 'Please fill in both fields.';
    return;
  }
  save(this, d);
});

document.getElementById('pane-password').addEventListener('submit', async function (e) {
  e.preventDefault();
  var form = this;
  var d = formData(form);
  var err = form.querySelector('.form-error');
  err.textContent = '';
  if (d.password.length < 8 || !/[A-Za-z]/.test(d.password) || !/[0-9]/.test(d.password)) {
    err.textContent = 'Password must be at least 8 characters with letters and numbers.';
    return;
  }
  if (d.password != d.confirm) {
    err.textContent = 'Passwords do not match.';
    return;
  }
  try {
    await apiChangePassword(user.user_id, d.current, d.password);
    form.reset();
    toast('Password changed.');
  } catch (error) {
    err.textContent = error.message;
  }
});

async function load() {
  me = await apiGetProfile(user.user_id);
  showMe();
  fillAddress(me.address);
}

load();
