var registerForm = document.getElementById('registerForm');
var errorMsg = document.getElementById('errorMsg');

registerForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  errorMsg.textContent = '';

  var firstName = document.getElementById('firstName').value.trim();
  var lastName = document.getElementById('lastName').value.trim();
  var email = document.getElementById('email').value.trim();
  var username = document.getElementById('username').value.trim();
  var password = document.getElementById('password').value;
  var confirmPassword = document.getElementById('confirmPassword').value;

  if (firstName == '' || lastName == '' || email == '' || username == '' || password == '' || confirmPassword == '') {
    errorMsg.textContent = 'Please fill in all fields.';
    return;
  }

  if (password.length < 8) {
    errorMsg.textContent = 'Password must be at least 8 characters.';
    return;
  }

  if (password != confirmPassword) {
    errorMsg.textContent = 'Passwords do not match.';
    return;
  }

  try {
    var res = await fetch(API + '/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: firstName,
        lastName: lastName,
        email: email,
        username: username,
        password: password
      })
    });
    var data = await res.json();

    if (!res.ok) {
      throw new Error(data.message);
    }

    alert('Account created! You can now log in.');
    window.location.href = 'login.html';
  } catch (error) {
    errorMsg.textContent = error.message;
  }
});