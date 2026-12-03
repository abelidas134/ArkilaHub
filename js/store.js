// Accounts now live in MySQL (through the backend)
// Only the "who is logged in" part stays in the browser

var API = 'http://localhost:3000/api';

// who is logged in right now (null if nobody)
function getCurrentUser() {
  var session = localStorage.getItem('session');
  if (session == null) {
    return null;
  }
  return JSON.parse(session);
}

function logoutUser() {
  localStorage.removeItem('session');
  window.location.href = 'login.html';
}