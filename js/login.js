var loginForm = document.getElementById('loginForm');
var errorMsg = document.getElementById('errorMsg');
var notice = document.getElementById('notice');

// Already logged in? Go straight to the right page
var currentUser = getCurrentUser();
if (currentUser != null) {
  window.location.href = homeFor(currentUser.role);
}

// Messages from other pages (session ended, password changed, account created)
var msg = sessionStorage.getItem('loginNotice');
if (msg) {
  notice.textContent = msg;
  notice.classList.remove('hidden');
  sessionStorage.removeItem('loginNotice');
}

loginForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  errorMsg.textContent = '';

  var email = document.getElementById('email').value.trim();
  var password = document.getElementById('password').value;

  if (email == '' || password == '') {
    errorMsg.textContent = 'Please enter your email and password.';
    return;
  }

  var button = loginForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'LOGGING IN…';

  try {
    var user = await apiLogin(email, password);
    saveSession(user);

    // go back to the page they were trying to open, if any
    var after = sessionStorage.getItem('afterLogin');
    sessionStorage.removeItem('afterLogin');
    window.location.href = (after && user.role == 'customer') ? after : homeFor(user.role);
  } catch (error) {
    errorMsg.textContent = error.message;
    button.disabled = false;
    button.textContent = 'LOG IN';
  }
});

// Demo accounts (remove this block when the real back-end is connected)
if (USE_MOCK) {
  var demos = [
    ['Customer', 'juan@example.com'],
    ['Staff', 'staff@arkilahub.ph'],
    ['Admin', 'admin@arkilahub.ph']
  ];
  var box = '<details class="demo-box"><summary>Demo accounts (password: password123)</summary>';
  demos.forEach(function (d) {
    box += '<button type="button" data-email="' + d[1] + '"><strong>' + d[0] + '</strong> — ' + d[1] + '</button>';
  });
  box += '<button type="button" class="reset" id="resetDemo">Reset demo data</button></details>';
  document.getElementById('demoAccounts').innerHTML = box;

  document.querySelectorAll('[data-email]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.getElementById('email').value = b.dataset.email;
      document.getElementById('password').value = 'password123';
    });
  });
  document.getElementById('resetDemo').addEventListener('click', function () {
    resetDemoData();
    toast('Demo data reset.');
  });
}
