// Book a Car page (design page 9)
//  - customer fills in dates and details
//  - the system checks the dates and approves or declines right away (FR-BKG-02 to 04)

var user = requireRole(['customer']);
setupTopbar('browse');

var carId = getParam('car_id');
document.getElementById('backBtn').innerHTML = backButton('vehicle-details.html?id=' + carId);

var form = document.getElementById('bookForm');
var errorMsg = document.getElementById('errorMsg');
var pickupInput = document.getElementById('pickupDate');
var returnInput = document.getElementById('returnDate');
var vehicle = null;

// earliest pick-up is now
pickupInput.min = toInputDateTime(new Date());

// dates chosen on the browse page
var saved = JSON.parse(sessionStorage.getItem('searchDates') || '{}');
if (saved.from && new Date(saved.from) > new Date()) pickupInput.value = saved.from;
if (saved.to) returnInput.value = saved.to;

function updatePrice() {
  var box = document.getElementById('priceBox');
  if (!vehicle) return;
  var a = pickupInput.value;
  var z = returnInput.value;
  returnInput.min = a || pickupInput.min;

  if (!a || !z || new Date(z) <= new Date(a)) {
    box.innerHTML = '<dt>Daily rate</dt><dd>' + peso(vehicle.daily_rate) + '</dd>' +
      '<dt>Security deposit</dt><dd>' + peso(vehicle.security_deposit) + '</dd>' +
      '<dt class="small" style="grid-column:1/-1">Pick your dates to see the total.</dt>';
    return;
  }
  var days = rentalDays(a, z);
  var fee = days * vehicle.daily_rate;
  box.innerHTML =
    '<dt>' + peso(vehicle.daily_rate, true) + ' × ' + days + ' day' + (days > 1 ? 's' : '') + '</dt><dd>' + peso(fee) + '</dd>' +
    '<dt>Security deposit <span class="small">(refundable)</span></dt><dd>' + peso(vehicle.security_deposit) + '</dd>' +
    '<dt class="total">To pay after approval</dt><dd class="total">' + peso(fee + vehicle.security_deposit) + '</dd>';
}

async function load() {
  try {
    vehicle = await apiGetVehicle(carId);
  } catch (error) {
    document.querySelector('.book-layout').innerHTML = '<p class="empty">' + esc(error.message) + ' <a href="browse-vehicles.html">Back to vehicles</a></p>';
    return;
  }

  document.getElementById('carSummary').innerHTML =
    '<div><h3>' + esc(vehicle.type) + '</h3><p class="small">' + esc(vehicle.brand + ' ' + vehicle.model) + '</p></div>' +
    '<div class="rate"><small>Rate</small><strong>' + peso(vehicle.daily_rate, true) + '</strong><small>a day</small></div>';
  document.getElementById('carIllus').src = vehicle.photo_url;

  var options = '';
  for (var i = 1; i <= vehicle.seats; i++) options += '<option>' + i + '</option>';
  document.getElementById('passengers').innerHTML = options;

  // fill in what we already know about the customer
  var me = await apiGetProfile(user.user_id);
  document.getElementById('fullName').value = me.full_name;
  document.getElementById('phone').value = me.phone || '';
  if (me.address) {
    document.getElementById('address').value = [me.address.street, me.address.barangay, me.address.city, me.address.province].filter(Boolean).join(', ');
  }
  document.getElementById('licenseNo').value = me.license_no || '';
  document.getElementById('licenseExpiry').value = me.license_expiry || '';

  updatePrice();
}

pickupInput.addEventListener('change', updatePrice);
returnInput.addEventListener('change', updatePrice);

form.addEventListener('submit', async function (e) {
  e.preventDefault();
  errorMsg.textContent = '';
  form.querySelectorAll('.invalid').forEach(function (el) { el.classList.remove('invalid'); });

  var data = formData(form);
  var required = ['pickup_location', 'dropoff_location', 'pickup_date', 'return_date', 'full_name', 'phone', 'address', 'license_no', 'license_expiry'];
  var missing = required.filter(function (n) { return !data[n]; });
  if (missing.length) {
    missing.forEach(function (n) { form.elements[n].classList.add('invalid'); });
    errorMsg.textContent = 'Please fill in all required fields.';
    form.elements[missing[0]].focus();
    return;
  }
  if (new Date(data.pickup_date) < new Date()) {
    errorMsg.textContent = 'The pick-up date and time cannot be in the past.';
    pickupInput.classList.add('invalid');
    return;
  }
  if (new Date(data.return_date) <= new Date(data.pickup_date)) {
    errorMsg.textContent = 'The return date and time must be after the pick-up.';
    returnInput.classList.add('invalid');
    return;
  }
  if (new Date(data.license_expiry) < new Date(data.return_date)) {
    errorMsg.textContent = 'Your driver\'s license must be valid until the return date.';
    return;
  }

  data.vehicle_id = vehicle.vehicle_id;
  data.user_id = user.user_id;
  // send the dates with their time zone so the server reads them correctly
  data.pickup_date = new Date(data.pickup_date).toISOString();
  data.return_date = new Date(data.return_date).toISOString();

  var btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Checking…';

  try {
    var booking = await apiCreateBooking(data);
    showResult(booking);
  } catch (error) {
    errorMsg.textContent = error.message;
  }
  btn.disabled = false;
  btn.textContent = 'Continue';
});

function showResult(b) {
  var body = document.getElementById('resultBody');
  if (b.status == 'Approved') {
    body.innerHTML =
      '<div class="result-icon ok">✓</div>' +
      '<h2 id="resultTitle">BOOKING APPROVED!</h2>' +
      '<p>Your booking reference is</p>' +
      '<div class="ref">' + esc(b.ref) + '</div>' +
      '<p class="small">' + esc(b.vehicle.brand + ' ' + b.vehicle.model) + ' · ' + fmtDateTime(b.pickup_date) + ' → ' + fmtDateTime(b.return_date) + '</p>' +
      '<div class="notice" style="margin-top:16px;text-align:left"><div><strong>Pay ' + peso(b.amount_due) + ' within 24 hours</strong>' +
      'Unpaid bookings are cancelled automatically on ' + fmtDateTime(b.pay_deadline) + '.</div></div>' +
      '<div class="form-actions">' +
        '<a href="my-bookings.html" class="btn btn-outline">Pay later</a>' +
        '<a href="pay.html?id=' + b.booking_id + '" class="btn btn-primary">Pay now</a>' +
      '</div>';
  } else {
    body.innerHTML =
      '<div class="result-icon no">✕</div>' +
      '<h2 id="resultTitle">BOOKING DECLINED</h2>' +
      '<p>' + esc(b.decline_reason) + '</p>' +
      '<p class="small muted" style="margin-top:8px">Reference ' + esc(b.ref) + ' · nothing was charged.</p>' +
      '<div class="form-actions">' +
        '<button type="button" class="btn btn-outline" data-close>Change dates</button>' +
        '<a href="browse-vehicles.html" class="btn btn-primary">See other cars</a>' +
      '</div>';
  }
  openModal('resultModal');
}

load();
