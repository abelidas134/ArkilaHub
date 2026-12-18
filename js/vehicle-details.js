// Car Details page (design pages 6, 7, 8)

setupTopbar('browse');
document.getElementById('backBtn').innerHTML = backButton('browse-vehicles.html');

var vehicleId = getParam('id');
var box = document.getElementById('details');

var DOT_COLORS = {
  'Available': '#2e9e4f',
  'Reserved': '#2f6fdb',
  'Rented': '#FFC000',
  'Under Maintenance': '#d23c3c',
  'Unavailable': '#8c8c8c'
};

function ratingWord(r) {
  if (r >= 4.8) return 'Excellent';
  if (r >= 4.5) return 'Very good';
  if (r >= 4) return 'Good';
  return 'New';
}

// Big photo + small ones to click through (FR-BKG-01: view each vehicle's photos)
function galleryHtml(v) {
  var list = (v.photos && v.photos.length) ? v.photos : [v.photo_url];
  var html = '<div class="gallery"><div class="details-photo"><img id="mainPhoto" src="' + esc(list[0]) + '" alt="' + esc(v.brand + ' ' + v.model) + '"></div>';
  if (list.length > 1) {
    html += '<div class="thumbs" role="list">' + list.map(function (src, i) {
      return '<button type="button" class="' + (i == 0 ? 'active' : '') + '" data-src="' + esc(src) + '" aria-label="Photo ' + (i + 1) + ' of ' + list.length + '">' +
        '<img src="' + esc(src) + '" alt=""></button>';
    }).join('') + '</div>';
  }
  return html + '</div>';
}

document.addEventListener('click', function (e) {
  var t = e.target.closest('.thumbs [data-src]');
  if (!t) return;
  document.getElementById('mainPhoto').src = t.dataset.src;
  document.querySelectorAll('.thumbs button').forEach(function (b) { b.classList.toggle('active', b == t); });
});

async function load() {
  try {
    var v = await apiGetVehicle(vehicleId);
    document.title = v.brand + ' ' + v.model + ' | ArkilaHub';
    document.getElementById('lateTerm').textContent = peso(v.late_fee, true) + ' per hour';

    var canRent = v.status == 'Available' || v.status == 'Reserved';
    var rating = v.rating
      ? '<div class="rating"><span class="rating-badge">' + v.rating.toFixed(1) + ' ★</span>' +
        '<small><strong>' + ratingWord(v.rating) + '</strong>' + v.reviews + ' reviews</small></div>'
      : '<div class="rating"><small>No reviews yet</small></div>';

    box.innerHTML =
      galleryHtml(v) +
      '<div class="details-body">' +
        '<div class="details-status">' + esc(v.status) + '<span class="dot" style="background:' + (DOT_COLORS[v.status] || '#999') + '"></span></div>' +
        '<h2>' + esc(v.type) + '</h2>' +
        '<p class="model">' + esc(v.brand + ' ' + v.model) + ' · ' + v.year + '</p>' +
        '<div class="rating-row">' + rating +
          '<div class="price">' + peso(v.daily_rate, true) + '<small>a day</small></div>' +
        '</div>' +
        '<ul class="spec-list">' +
          '<li>⚙️ ' + esc(v.transmission) + '</li>' +
          '<li>👤 ' + v.seats + ' People</li>' +
          '<li>❄️ Airconditioned</li>' +
          '<li>📏 ' + v.km_limit + ' km/day limit</li>' +
          '<li>⛽ ' + esc(v.fuel_type) + '</li>' +
        '</ul>' +
        '<div class="rate-box">' +
          '<div>Daily rate<strong>' + peso(v.daily_rate, true) + '</strong></div>' +
          '<div>Security deposit<strong>' + peso(v.security_deposit, true) + '</strong></div>' +
          '<div>Late fee<strong>' + peso(v.late_fee, true) + '/hr</strong></div>' +
        '</div>' +
        '<div class="details-foot">' +
          (canRent
            ? '<a class="btn btn-yellow" href="booking.html?car_id=' + v.vehicle_id + '">Rent</a>'
            : '<span class="btn btn-yellow disabled" aria-disabled="true">Not available</span>') +
        '</div>' +
      '</div>';

    var schedule = await apiGetVehicleSchedule(vehicleId);
    var ul = document.getElementById('schedule');
    if (schedule.length == 0) {
      ul.innerHTML = '<li class="muted">No bookings yet — any dates are open.</li>';
    } else {
      ul.innerHTML = schedule.map(function (s) {
        return '<li><span>' + fmtDateTime(s.from) + ' → ' + fmtDateTime(s.to) + '</span>' + statusPill(s.status == 'Ongoing' ? 'Rented' : 'Reserved') + '</li>';
      }).join('');
    }
  } catch (error) {
    box.innerHTML = '<p class="empty">' + esc(error.message) + ' <a href="browse-vehicles.html">Back to vehicles</a></p>';
  }
}

load();
