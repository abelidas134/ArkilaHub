// Select a Vehicle page
//  - anyone can browse; logging in is only needed to book
//  - search box + filters (FR-BKG-01)

setupTopbar('browse');

var carList = document.getElementById('carList');
var resultCount = document.getElementById('resultCount');
var filterForm = document.getElementById('filters');
var searchInput = document.getElementById('search');

// Keep the chosen dates when moving to the booking page
var saved = JSON.parse(sessionStorage.getItem('searchDates') || '{}');
if (saved.from) document.getElementById('from').value = saved.from;
if (saved.to) document.getElementById('to').value = saved.to;
document.getElementById('from').min = toInputDateTime(new Date());

function readFilters() {
  var f = formData(filterForm);
  f.search = searchInput.value.trim();
  // only use the dates when both are picked
  if (!f.from || !f.to || new Date(f.to) <= new Date(f.from)) {
    delete f.from;
    delete f.to;
  } else {
    f.from = new Date(f.from).toISOString();
    f.to = new Date(f.to).toISOString();
  }
  Object.keys(f).forEach(function (k) { if (!f[k]) delete f[k]; });
  return f;
}

function carCard(v, datesPicked) {
  var free = v.status == 'Available' && (!datesPicked || v.free_on_dates);
  var link = 'vehicle-details.html?id=' + v.vehicle_id;

  var action;
  if (free) {
    action = '<span class="rent-btn">Rent</span>';
  } else if (v.status == 'Under Maintenance' || v.status == 'Unavailable') {
    action = statusPill(v.status);
  } else if (datesPicked && !v.free_on_dates) {
    action = statusPill('Reserved') + '<div class="small" style="margin-top:4px">Booked on your dates</div>';
  } else {
    action = statusPill(v.status) + '<div class="small" style="margin-top:4px">Pick dates to check</div>';
  }

  return '<a class="car-card' + (free ? '' : ' not-free') + '" href="' + link + '">' +
    '<div class="car-img"><img src="' + esc(v.photo_url) + '" alt="' + esc(v.brand + ' ' + v.model) + '" loading="lazy"></div>' +
    '<div class="car-info">' +
      '<h2>' + esc(v.type) + '</h2>' +
      '<p class="model">' + esc(v.brand + ' ' + v.model) + '</p>' +
      '<div class="specs"><span>⚙️ ' + esc(v.transmission) + '</span><span>|</span><span>👤 ' + v.seats + ' People</span></div>' +
    '</div>' +
    '<div class="car-price"><strong>' + peso(v.daily_rate, true) + '</strong><span>a day</span></div>' +
    '<div class="car-action">' + action + '</div>' +
  '</a>';
}

async function loadVehicles() {
  var filters = readFilters();
  sessionStorage.setItem('searchDates', JSON.stringify({
    from: document.getElementById('from').value,
    to: document.getElementById('to').value
  }));

  try {
    var vehicles = await apiGetVehicles(filters);
    var datesPicked = !!filters.from;

    // free cars first
    vehicles.sort(function (a, b) {
      var fa = a.status == 'Available' && (!datesPicked || a.free_on_dates) ? 0 : 1;
      var fb = b.status == 'Available' && (!datesPicked || b.free_on_dates) ? 0 : 1;
      return fa - fb || a.daily_rate - b.daily_rate;
    });

    if (vehicles.length == 0) {
      carList.innerHTML = '<div class="empty"><img src="images/cars/car-hatchback.png" alt="">No vehicles found. Try other filters.</div>';
      resultCount.textContent = '';
      return;
    }

    var freeCount = vehicles.filter(function (v) {
      return v.status == 'Available' && (!datesPicked || v.free_on_dates);
    }).length;
    resultCount.textContent = vehicles.length + ' vehicle(s) · ' + freeCount + ' available' + (datesPicked ? ' on your dates' : '');
    carList.innerHTML = vehicles.map(function (v) { return carCard(v, datesPicked); }).join('');
  } catch (error) {
    carList.innerHTML = '<p class="empty">Could not load vehicles. ' + esc(error.message) + '</p>';
  }
}

filterForm.addEventListener('change', loadVehicles);
document.getElementById('searchForm').addEventListener('submit', function (e) {
  e.preventDefault();
  loadVehicles();
});

var typing;
searchInput.addEventListener('input', function () {
  clearTimeout(typing);
  typing = setTimeout(loadVehicles, 250);
});

document.getElementById('clearFilters').addEventListener('click', function () {
  filterForm.reset();
  searchInput.value = '';
  loadVehicles();
});

loadVehicles();
