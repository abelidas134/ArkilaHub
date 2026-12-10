// Show / hide password buttons on the auth pages
var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-7 0-11-7-11-7a19 19 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c7 0 11 7 11 7a19 19 0 0 1-2.2 3.2M1 1l22 22"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/></svg>';

document.querySelectorAll('.pw-toggle').forEach(function (btn) {
  btn.innerHTML = EYE;
  btn.addEventListener('click', function () {
    var input = document.getElementById(btn.dataset.for);
    var show = input.type == 'password';
    input.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_OFF : EYE;
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
});

// A strong password: at least 8 characters with letters and numbers
function passwordProblem(pw) {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must have both letters and numbers.';
  return null;
}

// 0 to 4 for the strength bar
function passwordScore(pw) {
  var score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;
  return score;
}

function wireStrengthMeter(inputId, meterId) {
  var input = document.getElementById(inputId);
  var bar = document.querySelector('#' + meterId + ' span');
  var colors = ['#d23c3c', '#d23c3c', '#e0a800', '#7fb93c', '#2e9e4f'];
  input.addEventListener('input', function () {
    var s = input.value ? passwordScore(input.value) : 0;
    bar.style.width = (s * 25) + '%';
    bar.style.backgroundColor = colors[s];
  });
}
