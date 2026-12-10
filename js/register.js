var registerForm = document.getElementById('registerForm');
var errorMsg = document.getElementById('errorMsg');

wireStrengthMeter('password', 'meter');

// ---------- Address dropdowns (region -> province -> city -> barangay) ----------
var regionSel = document.getElementById('region');
var provinceSel = document.getElementById('province');
var citySel = document.getElementById('city');
var barangaySel = document.getElementById('barangay');

function fillSelect(select, items, placeholder) {
  var html = '<option value="">' + placeholder + '</option>';
  items.forEach(function (name) {
    html += '<option>' + esc(name) + '</option>';
  });
  select.innerHTML = html;
  select.disabled = items.length == 0;
}

function resetSelect(select, text) {
  select.innerHTML = '<option value="">' + text + '</option>';
  select.disabled = true;
}

apiGetAddressOptions('region').then(function (list) {
  fillSelect(regionSel, list, 'Select region');
});

regionSel.addEventListener('change', async function () {
  resetSelect(citySel, 'Select province first');
  resetSelect(barangaySel, 'Select city first');
  if (!regionSel.value) return resetSelect(provinceSel, 'Select region first');
  fillSelect(provinceSel, await apiGetAddressOptions('province', regionSel.value), 'Select province');
});

provinceSel.addEventListener('change', async function () {
  resetSelect(barangaySel, 'Select city first');
  if (!provinceSel.value) return resetSelect(citySel, 'Select province first');
  fillSelect(citySel, await apiGetAddressOptions('city', regionSel.value, provinceSel.value), 'Select city / municipality');
});

citySel.addEventListener('change', async function () {
  if (!citySel.value) return resetSelect(barangaySel, 'Select city first');
  fillSelect(barangaySel, await apiGetAddressOptions('barangay', regionSel.value, provinceSel.value, citySel.value), 'Select barangay');
});

// ---------- Submit ----------
registerForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  errorMsg.textContent = '';
  registerForm.querySelectorAll('.invalid').forEach(function (el) { el.classList.remove('invalid'); });

  var data = formData(registerForm);

  // every field is required
  var missing = [];
  ['first_name', 'last_name', 'email', 'phone', 'password', 'confirm_password', 'license_no',
   'license_expiry', 'region', 'province', 'city', 'barangay', 'street'].forEach(function (name) {
    if (!data[name]) {
      missing.push(name);
      registerForm.elements[name].classList.add('invalid');
    }
  });
  if (missing.length) {
    errorMsg.textContent = 'Please fill in all fields.';
    registerForm.elements[missing[0]].focus();
    return;
  }

  if (!/^\S+@\S+\.\S+$/.test(data.email)) {
    errorMsg.textContent = 'Please enter a valid email address.';
    return;
  }
  if (!/^(09|\+639)\d{9}$/.test(data.phone.replace(/[\s-]/g, ''))) {
    errorMsg.textContent = 'Please enter a valid mobile number (e.g. 0917 123 4567).';
    return;
  }
  var pwProblem = passwordProblem(data.password);
  if (pwProblem) {
    errorMsg.textContent = pwProblem;
    return;
  }
  if (data.password != data.confirm_password) {
    errorMsg.textContent = 'Passwords do not match.';
    return;
  }
  if (new Date(data.license_expiry) < new Date()) {
    errorMsg.textContent = 'Your driver\'s license has expired.';
    return;
  }
  if (!document.getElementById('consent').checked) {
    errorMsg.textContent = 'Please agree to the data privacy notice to continue.';
    return;
  }

  var button = registerForm.querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    await apiRegister(data);
    sessionStorage.setItem('loginNotice', 'Account created! You can now log in.');
    window.location.href = 'login.html';
  } catch (error) {
    errorMsg.textContent = error.message;
    button.disabled = false;
  }
});
