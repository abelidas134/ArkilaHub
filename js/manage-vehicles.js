// Vehicles & Rates (FR-FLT-01, FR-FLT-02) - admin

requireRole(['admin']);
setupSidebar('vehicles');

var vehicles = [];
var editing = null;     // vehicle being edited, or null when adding
var newPhoto = null;    // picture chosen in the form (data URL)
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
var preview = document.getElementById('photoPreview');

function openForm(v) {
  editing = v || null;
  newPhoto = null;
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
    preview.src = v.photo_url;
  } else {
    form.elements.year.value = new Date().getFullYear();
    form.elements.seats.value = 5;
    form.elements.km_limit.value = 200;
    statusSel.value = 'Available';
    preview.src = TYPE_PICTURES[form.elements.type.value];
  }
  openModal('vehModal');
  form.elements.plate_no.focus();
}

document.getElementById('addVehicle').addEventListener('click', function () { openForm(null); });

document.getElementById('vtype').addEventListener('change', function () {
  var usingDrawing = !newPhoto && (!editing || preview.src.indexOf('images/cars/') != -1);
  if (usingDrawing) preview.src = TYPE_PICTURES[this.value];
});

document.getElementById('photoFile').addEventListener('change', async function () {
  var file = this.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    document.getElementById('vehError').textContent = 'The picture is too big (8 MB max).';
    this.value = '';
    return;
  }
  try {
    newPhoto = await resizePhoto(file, 900);
    preview.src = newPhoto;
  } catch (error) {
    document.getElementById('vehError').textContent = error.message;
  }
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

  if (newPhoto) {
    d.photo = newPhoto;
  } else if (!editing || (editing.photo_url || '').indexOf('images/cars/') != -1) {
    d.photo_url = TYPE_PICTURES[d.type];
  }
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
