// - Only logged in users can see this page
// - Shows the name of the user at the top
// - Loads the cars from the database
// - Search bar filters the cars

// Checks if logged in
var user = getCurrentUser();
if (user == null) {
  window.location.href = 'login.html';
} else {
  document.querySelector('.profile span').textContent = user.full_name;
}

// 2. Logout when the profile is clicked
document.querySelector('.profile').addEventListener('click', function () {
  var sure = confirm('Do you want to log out?');
  if (sure == true) {
    logoutUser();
  }
});

// 3. Load the cars from the backend
var carList = document.getElementById('carList');
var cards = [];

async function loadVehicles() {
  try {
    var res = await fetch(API + '/vehicles');
    var vehicles = await res.json();

    var html = '';
    for (var i = 0; i < vehicles.length; i++) {
      var v = vehicles[i];
      html += `
        <article class="car-card">
          <div class="car-img">
            <div class="car-img-inner">
              <img src="${v.photo_url}" alt="${v.brand} ${v.model}">
            </div>
          </div>

          <div class="car-info">
            <h2>${v.type}</h2>
            <p class="model">${v.brand} ${v.model}</p>
            <div class="specs">
              <span>⚙️ ${v.transmission}</span>
              <span class="divider">|</span>
              <span>👤 ${v.seats} People</span>
            </div>
          </div>

          <div class="car-price">
            <strong>₱${Number(v.daily_rate).toLocaleString()}</strong>
            <span>a day</span>
          </div>

          <a href="booking.html?car_id=${v.vehicle_id}" class="rent-btn">Rent</a>
        </article>`;
    }
    carList.innerHTML = html;

    // Grab the cards AFTER they exist so search can use them
    cards = document.querySelectorAll('.car-card');
  } catch (error) {
    carList.innerHTML = '<p class="no-results" style="display:block">Could not load vehicles. Is the backend running?</p>';
  }
}

loadVehicles();

// 4. Search
var searchForm = document.querySelector('.searchbar');
var searchInput = document.querySelector('input[name="search"]');

var noResults = document.createElement('p');
noResults.className = 'no-results';
noResults.textContent = 'No vehicles found.';
document.querySelector('.content').appendChild(noResults);

function searchCars() {
  var keyword = searchInput.value.trim().toLowerCase();
  var count = 0;

  for (var i = 0; i < cards.length; i++) {
    var text = cards[i].textContent.toLowerCase();

    if (text.indexOf(keyword) != -1) {
      cards[i].style.display = '';
      count++;
    } else {
      cards[i].style.display = 'none';
    }
  }

  if (count == 0 && cards.length > 0) {
    noResults.style.display = 'block';
  } else {
    noResults.style.display = 'none';
  }
}

searchForm.addEventListener('submit', function (e) {
  e.preventDefault();
  searchCars();
});

searchInput.addEventListener('keyup', searchCars);