// Rental Agreement - view and print (FR-PAY-01)

var user = requireRole(['customer', 'staff', 'admin']);
setupTopbar('bookings');
document.getElementById('backBtn').innerHTML = backButton(user.role == 'customer' ? 'my-bookings.html' : 'all-bookings.html');

async function load() {
  var doc = document.getElementById('doc');
  try {
    var b = await apiGetBooking(getParam('id'));
    if (user.role == 'customer' && b.user_id != user.user_id) throw new Error('Agreement not found.');
    if (!b.agreement_no) throw new Error('This booking has no rental agreement (it was declined).');
    var v = b.vehicle;
    var c = b.customer;
    var addr = c.address ? [c.address.street, c.address.barangay, c.address.city, c.address.province].filter(Boolean).join(', ') : '—';

    doc.innerHTML =
      '<header class="doc-head">' +
        '<div class="doc-brand"><img src="images/logo.svg" alt=""><div><strong>ARKILAHUB</strong><span>Vehicle Rental · Self-drive</span></div></div>' +
        '<div class="doc-title"><h1>RENTAL AGREEMENT</h1><div class="no">' + esc(b.agreement_no) + '</div><div class="small">Booking ' + esc(b.ref) + ' · ' + fmtDate(b.approved_at) + '</div><div style="margin-top:6px">' + statusPill(b.rental_status || b.status) + '</div></div>' +
      '</header>' +

      '<div class="grid-2">' +
        '<div><h3>Renter</h3><dl class="kv">' +
          '<dt>Name</dt><dd>' + esc(c.full_name) + '</dd>' +
          '<dt>Mobile</dt><dd>' + esc(c.phone || '—') + '</dd>' +
          '<dt>Email</dt><dd>' + esc(c.email) + '</dd>' +
          '<dt>License No.</dt><dd>' + esc(c.license_no || '—') + '</dd>' +
          '<dt>Address</dt><dd>' + esc(addr) + '</dd>' +
        '</dl></div>' +
        '<div><h3>Vehicle</h3><dl class="kv">' +
          '<dt>Vehicle</dt><dd>' + esc(v.brand + ' ' + v.model + ' ' + v.year) + '</dd>' +
          '<dt>Type</dt><dd>' + esc(v.type) + '</dd>' +
          '<dt>Plate No.</dt><dd>' + esc(v.plate_no) + '</dd>' +
          '<dt>Transmission</dt><dd>' + esc(v.transmission) + '</dd>' +
          '<dt>Fuel</dt><dd>' + esc(v.fuel_type) + '</dd>' +
        '</dl></div>' +
      '</div>' +

      '<h3>Rental period</h3>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th></th><th>Date &amp; time</th><th>Location</th></tr></thead><tbody>' +
        '<tr><td>Pick-up</td><td>' + fmtDateTime(b.pickup_date) + '</td><td>' + esc(b.pickup_location) + '</td></tr>' +
        '<tr><td>Return</td><td>' + fmtDateTime(b.return_date) + '</td><td>' + esc(b.dropoff_location) + '</td></tr>' +
      '</tbody></table></div>' +

      '<h3>Charges</h3>' +
      '<div class="table-wrap"><table class="data"><tbody>' +
        '<tr><td>Daily rate</td><td class="num">' + peso(b.daily_rate) + '</td></tr>' +
        '<tr><td>Rental days</td><td class="num">' + b.days + '</td></tr>' +
        '<tr><td>Rental fee</td><td class="num">' + peso(b.total_fee) + '</td></tr>' +
        '<tr><td>Security deposit (refundable)</td><td class="num">' + peso(b.deposit) + '</td></tr>' +
        '<tr><td>Late return fee</td><td class="num">' + peso(v.late_fee) + ' per hour</td></tr>' +
        '<tr><td>Daily mileage limit</td><td class="num">' + v.km_limit + ' km</td></tr>' +
      '</tbody><tfoot><tr><td>Total paid so far</td><td class="num">' + peso(b.paid_amount) + '</td></tr></tfoot></table></div>' +

      '<h3>Terms</h3>' +
      '<ol>' +
        '<li>The vehicle is for self-drive use only by the renter named above, who must hold a valid driver\'s license.</li>' +
        '<li>The rental fee and security deposit must be paid before pick-up. Unpaid bookings are cancelled 24 hours after approval.</li>' +
        '<li>The vehicle must be returned on the agreed date and time. Late returns are charged per hour at the rate above.</li>' +
        '<li>The vehicle must be returned with the same fuel level. Missing fuel is charged at ' + peso(FUEL_CHARGE_PER_EIGHTH, true) + ' per 1/8 tank.</li>' +
        '<li>Damage found on return is charged to the renter and deducted from the security deposit. Any amount above the deposit must be paid on return.</li>' +
        '<li>Accidents and incidents must be reported to ArkilaHub right away.</li>' +
        '<li>Personal data is handled under the Data Privacy Act of 2012 (RA 10173).</li>' +
      '</ol>' +

      '<div class="signatures"><div>' + esc(c.full_name) + '<br><span class="muted">Renter</span></div><div>ArkilaHub Representative<br><span class="muted">Staff</span></div></div>';
  } catch (error) {
    doc.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
  }
}

load();
