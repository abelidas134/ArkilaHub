// Vehicles & Rates (FR-FLT-01, FR-FLT-02) - admin

requireRole(['admin']);
setupSidebar('vehicles');

var vehicles = [];
var editing = null;     // vehicle being edited, or null when adding
var photos = [];        // photos in the form, cover first (addresses or new data URLs)
var MAX_PHOTOS = 6;
var removing = null;

var TYPE_PICTURES = {
  'Compact Hatchback': 'images/cars/car-hatchback.png',
  'Sedan': 'images/cars/car-sedan.svg',
  'MPV': 'images/cars/car-mpv.svg',
  'SUV': 'images/cars/car-suv.svg',
  'Van': 'images/cars/car-van.svg'
};

function render() {
  var q = document.getElementById('q').value.trim().toLowerCase();
  var type = document.getElementById('type').value;
  var st = document.getElementById('status').value;
  var list = vehicles.filter(function (v) {
    if (type && v.type != type) return false;
    if (st && v.status != st) return false;
    if (q && (v.plate_no + ' ' + v.brand + ' ' + v.model).toLowerCase().indexOf(q) == -1) return false;
    return true;
  });
  document.getElementById('rows').innerHTML = list.length ? list.map(function (v) {
    return '<tr>' +
      '<td><div class="veh-cell"><img src="' + esc(v.photo_url) + '" alt=""><div><strong>' + esc(v.brand + ' ' + v.model) + '</strong>' +
        '<span class="small muted">' + esc(v.plate_no) + ' · ' + esc(v.type) + ' · ' + (v.year || '—') + ' · ' + esc(v.transmission) + '</span></div></div></td>' +
      '<td>' + v.seats + '</td>' +
      '<td class="num">' + peso(v.daily_rate) + '</td>' +
      '<td class="num">' + peso(v.security_deposit) + '</td>' +
      '<td class="num">' + peso(v.late_fee) + '</td>' +
      '<td>' + statusPill(v.status) + '</td>' +
      '<td class="actions"><button class="btn btn-outline btn-sm" data-edit="' + v.vehicle_id + '">Edit</button>' +
        '<button class="btn btn-danger btn-sm" data-del="' + v.vehicle_id + '">Remove</button></td>' +
    '</tr>';
  }).join('') : tableMessage(7, 'No vehicles match.');
}

async function load() {
  vehicles = await apiGetVehicles();
  vehicles.sort(function (a, b) { return (a.brand + a.model).localeCompare(b.brand + b.model); });
  render();
}

['q', 'type', 'status'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', render);
});

// ---------- add / edit ----------
var form = document.getElementById('vehForm');

function isDrawing(src) {
  return String(src || '').indexOf('images/cars/') == 0;
}

// Photo tiles: click one to make it the cover, × to remove it
function renderPhotos() {
  var grid = document.getElementById('photoGrid');
  if (!photos.length) {
    grid.innerHTML = '<div class="photo-tile cover"><img src="' + TYPE_PICTURES[form.elements.type.value] + '" alt="Drawing for this vehicle type"><span class="cover-tag">Drawing</span></div>';
    return;
  }
  grid.innerHTML = photos.map(function (src, i) {
    return '<div class="photo-tile' + (i == 0 ? ' cover' : '') + '" data-cover="' + i + '" title="' + (i == 0 ? 'Cover photo' : 'Make this the cover') + '">' +
      '<img src="' + esc(src) + '" alt="Photo ' + (i + 1) + '">' +
      (i == 0 ? '<span class="cover-tag">Cover</span>' : '') +
      '<button type="button" data-remove="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></div>';
  }).join('');
  document.querySelector('.photo-add').classList.toggle('hidden', photos.length >= MAX_PHOTOS);
}

document.getElementById('photoGrid').addEventListener('click', function (e) {
  var rm = e.target.closest('[data-remove]');
  if (rm) {
    photos.splice(Number(rm.dataset.remove), 1);
    renderPhotos();
    return;
  }
  var tile = e.target.closest('[data-cover]');
  if (tile && tile.dataset.cover != '0') {
    var moved = photos.splice(Number(tile.dataset.cover), 1)[0];
    photos.unshift(moved);
    renderPhotos();
  }
});

function openForm(v) {
  editing = v || null;
  form.reset();
  document.getElementById('vehError').textContent = '';
  document.getElementById('vehTitle').textContent = v ? 'Edit ' + v.brand + ' ' + v.model : 'Add vehicle';

  var statusSel = document.getElementById('vstatus');
  // Reserved / Rented can't be picked, but an edited car may already have them
  Array.prototype.forEach.call(statusSel.options, function (o) {
    o.disabled = (o.value == 'Reserved' || o.value == 'Rented') && !(v && v.status == o.value);
  });

  if (v) {
    ['plate_no', 'brand', 'model', 'year', 'seats', 'transmission', 'fuel_type', 'km_limit', 'daily_rate', 'security_deposit', 'late_fee'].forEach(function (k) {
      form.elements[k].value = v[k] == null ? '' : v[k];
    });
    form.elements.type.value = v.type;
    statusSel.value = v.status;
    photos = (v.photos && v.photos.length ? v.photos : [v.photo_url]).filter(function (src) { return src && !isDrawing(src); });
  } else {
    form.elements.year.value = new Date().getFullYear();
    form.elements.seats.value = 5;
    form.elements.km_limit.value = 200;
    statusSel.value = 'Available';
    photos = [];
  }
  renderPhotos();
  openModal('vehModal');
  form.elements.plate_no.focus();
}

document.getElementById('addVehicle').addEventListener('click', function () { openForm(null); });

document.getElementById('vtype').addEventListener('change', renderPhotos);

document.getElementById('photoFile').addEventListener('change', async function () {
  var err = document.getElementById('vehError');
  err.textContent = '';
  var files = Array.prototype.slice.call(this.files);
  this.value = '';
  if (photos.length + files.length > MAX_PHOTOS) {
    err.textContent = 'Up to ' + MAX_PHOTOS + ' photos per vehicle. Only the first ' + (MAX_PHOTOS - photos.length) + ' were added.';
    files = files.slice(0, MAX_PHOTOS - photos.length);
  }
  for (var i = 0; i < files.length; i++) {
    if (files[i].size > 8 * 1024 * 1024) {
      err.textContent = files[i].name + ' is too big (8 MB max).';
      continue;
    }
    try {
      photos.push(await resizePhoto(files[i], 900));
    } catch (error) {
      err.textContent = error.message;
    }
  }
  renderPhotos();
});

form.addEventListener('submit', async function (e) {
  e.preventDefault();
  var err = document.getElementById('vehError');
  err.textContent = '';
  var d = formData(form);

  var required = ['plate_no', 'brand', 'model', 'type', 'year', 'seats', 'transmission', 'fuel_type', 'km_limit', 'daily_rate', 'security_deposit', 'late_fee'];
  var missing = required.filter(function (k) { return d[k] === '' || d[k] == null; });
  if (missing.length) {
    err.textContent = 'Please fill in all fields.';
    form.elements[missing[0]].focus();
    return;
  }
  ['year', 'seats', 'km_limit'].forEach(function (k) { d[k] = parseInt(d[k], 10); });
  ['daily_rate', 'security_deposit', 'late_fee'].forEach(function (k) { d[k] = Math.round(Number(d[k]) * 100) / 100; });
  if (d.daily_rate <= 0) {
    err.textContent = 'The daily rate must be more than zero.';
    return;
  }
  if (d.seats < 1) {
    err.textContent = 'Seating capacity must be at least 1.';
    return;
  }
  d.plate_no = d.plate_no.toUpperCase();

  // all photos in order (cover first); with none, the drawing for the type is used
  d.photos = photos.slice();
  if (!photos.length) d.photo_url = TYPE_PICTURES[d.type];
  if (editing) d.vehicle_id = editing.vehicle_id;

  var btn = document.getElementById('vehSave');
  btn.disabled = true;
  try {
    await apiSaveVehicle(d);
    closeModal('vehModal');
    toast(editing ? 'Vehicle updated.' : 'Vehicle added.');
    load();
  } catch (error) {
    err.textContent = error.message;
  }
  btn.disabled = false;
});

// ---------- remove ----------
document.getElementById('rows').addEventListener('click', function (e) {
  var ed = e.target.closest('[data-edit]');
  var del = e.target.closest('[data-del]');
  if (ed) {
    openForm(vehicles.filter(function (v) { return v.vehicle_id == ed.dataset.edit; })[0]);
  }
  if (del) {
    removing = vehicles.filter(function (v) { return v.vehicle_id == del.dataset.del; })[0];
    document.getElementById('delText').textContent = removing.brand + ' ' + removing.model + ' (' + removing.plate_no + ') will be removed from the fleet. ' +
      'Vehicles with an ongoing or upcoming booking cannot be removed.';
    document.getElementById('delError').textContent = '';
    openModal('delModal');
  }
});

document.getElementById('delBtn').addEventListener('click', async function () {
  try {
    await apiDeleteVehicle(removing.vehicle_id);
    closeModal('delModal');
    toast('Vehicle removed.');
    load();
  } catch (error) {
    document.getElementById('delError').textContent = error.message;
  }
});

load();
