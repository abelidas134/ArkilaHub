// Date range picker shared by the two report screens

function setupRange(onChange) {
  var fromEl = document.getElementById('from');
  var toEl = document.getElementById('to');
  var today = new Date();

  function setRange(kind) {
    var a = new Date(today);
    if (kind == 'month') a = new Date(today.getFullYear(), today.getMonth(), 1);
    if (kind == 'year') a = new Date(today.getFullYear(), 0, 1);
    if (kind == '30') a.setDate(a.getDate() - 29);
    if (kind == '90') a.setDate(a.getDate() - 89);
    fromEl.value = toInputDate(a);
    toEl.value = toInputDate(today);
    mark(kind);
    changed();
  }

  function mark(kind) {
    document.querySelectorAll('#quick .chip').forEach(function (c) {
      c.classList.toggle('active', c.dataset.range == kind);
    });
  }

  function changed() {
    var err = document.getElementById('rangeError');
    err.textContent = '';
    if (!fromEl.value || !toEl.value) return;
    if (fromEl.value > toEl.value) {
      err.textContent = 'The start date must be on or before the end date.';
      return;
    }
    document.getElementById('printRange').textContent = fmtDate(fromEl.value + 'T00:00') + ' to ' + fmtDate(toEl.value + 'T00:00') + ' · printed ' + fmtDate(new Date());
    onChange(fromEl.value, toEl.value);
  }

  document.getElementById('quick').addEventListener('click', function (e) {
    var c = e.target.closest('[data-range]');
    if (c) setRange(c.dataset.range);
  });
  fromEl.addEventListener('change', function () { mark(''); changed(); });
  toEl.addEventListener('change', function () { mark(''); changed(); });

  document.getElementById('exportBtn').addEventListener('click', async function () {
    if (!fromEl.value || !toEl.value || fromEl.value > toEl.value) return;
    var btn = this;
    btn.disabled = true;
    try {
      await apiExportReportPdf(btn.dataset.kind, fromEl.value, toEl.value);
    } catch (error) {
      toast(error.message, 'error');
    }
    btn.disabled = false;
  });

  setRange(getParam('range') || '90');
}

// Horizontal bars, biggest first
function barsHtml(items, label, value, money) {
  var max = items.reduce(function (m, x) { return Math.max(m, Math.abs(value(x))); }, 0) || 1;
  return items.map(function (x) {
    return '<li><span>' + esc(label(x)) + '</span>' +
      '<div class="track"><div class="fill" style="width:' + (Math.abs(value(x)) / max * 100) + '%"></div></div>' +
      '<span class="amt">' + (money ? peso(value(x)) : value(x)) + '</span></li>';
  }).join('');
}
