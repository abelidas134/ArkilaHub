// Email through Gmail SMTP with Nodemailer (FR-ACC-07)
// Without GMAIL_USER / GMAIL_APP_PASSWORD in .env the email is printed in the
// server console instead, so password reset can still be tested.
const nodemailer = require('nodemailer');

let transport = null;
function getTransport() {
  if (transport) return transport;
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return null;
  transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD }
  });
  return transport;
}

async function sendMail(to, subject, text, html) {
  const t = getTransport();
  if (!t) {
    console.log('\n[email not set up - printing instead]\nTo: ' + to + '\nSubject: ' + subject + '\n' + text + '\n');
    return { printed: true };
  }
  return t.sendMail({ from: '"ArkilaHub" <' + process.env.GMAIL_USER + '>', to, subject, text, html });
}

module.exports = { sendMail };
