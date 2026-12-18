// Sales and Revenue Report (FR-RPT-02) - admin

requireRole(['admin']);
setupSidebar('sales');
document.getElementById('exportBtn').dataset.kind = 'sales';

async function load(from, to) {
  try {
    var r = await apiGetSalesReport(from, to);
    var count = r.rows.length;

    document.getElementById('stats').innerHTML =
      '<div class="stat yellow"><div class="label">Net revenue</div><div class="value">' + peso(r.net, true) + '</div><div class="foot">Collected minus deposit refunds</div></div>' +
      '<div class="stat"><div class="label">Total collected</div><div class="value">' + peso(r.gross, true) + '</div><div class="foot">Incl. ' + peso(r.deposits, true) + ' in deposits</div></div>' +
      '<div class="stat"><div class="label">Deposits refunded</div><div class="value">' + peso(r.refunds, true) + '</div></div>' +
      '<div class="stat"><div class="label">Transactions</div><div class="value">' + count + '</div></div>';

    var methods = r.by_method.slice().sort(function (a, b) { return b.amount - a.amount; });
    document.getElementById('bars').innerHTML = methods.length
      ? barsHtml(methods, function (m) { return m.method; }, function (m) { return m.amount; }, true)
      : '<li class="muted">No payments in this period.</li>';

    document.getElementById('methodRows').innerHTML = methods.map(function (m) {
      return '<tr><td>' + esc(m.method) + '</td><td class="num">' + m.count + '</td><td class="num">' + peso(m.amount) + '</td></tr>';
    }).join('');
    document.getElementById('methodFoot').innerHTML = methods.length
      ? '<tr><td>Total</td><td class="num">' + count + '</td><td class="num">' + peso(r.net) + '</td></tr>' : '';

    var rows = r.rows.slice().sort(function (a, b) { return new Date(b.paid_on) - new Date(a.paid_on); });
    document.getElementById('rows').innerHTML = rows.length ? rows.map(function (p) {
      var refund = p.type == 'Deposit Refund';
      return '<tr><td class="nowrap">' + fmtDateTime(p.paid_on) + '</td>' +
        '<td class="nowrap">' + esc(p.receipt_no || '—') + '</td>' +
        '<td class="nowrap">' + esc(p.booking_ref) + '</td>' +
        '<td>' + esc(p.type) + '</td>' +
        '<td>' + esc(p.method) + '</td>' +
        '<td class="num">' + (refund ? '− ' : '') + peso(p.amount) + '</td></tr>';
    }).join('') : tableMessage(6, 'No payments in this period.');
  } catch (error) {
    document.getElementById('rows').innerHTML = tableMessage(6, esc(error.message));
  }
}

setupRange(load);
