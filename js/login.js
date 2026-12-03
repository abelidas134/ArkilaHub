var loginForm = document.getElementById('loginForm');
var errorMsg = document.getElementById('errorMsg');

// If the user is already logged in, no need to show the login page
var currentUser = getCurrentUser();
if (currentUser != null) {
  goToPage(currentUser);
}

loginForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  errorMsg.textContent = '';

  var username = document.getElementById('username').value.trim();
  var password = document.getElementById('password').value;

  if (username == '' || password == '') {
    errorMsg.textContent = 'Please enter your username and password.';
    return;
  }

  try {
    var res = await fetch(API + '/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username, password: password })
    });
    var user = await res.json();

    if (!res.ok) {
      throw new Error(user.message);
    }

    // Remember who is logged in (no password in here anymore)
    localStorage.setItem('session', JSON.stringify(user));
    goToPage(user);
  } catch (error) {
    errorMsg.textContent = error.message;
  }
});

function goToPage(user) {
  if (user.role == 'customer') {
    window.location.href = 'browse-vehicles.html';
  } else {
    window.location.href = 'admin.html';
  }
}