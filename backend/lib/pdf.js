// PDF export for the sales and maintenance reports (FR-RPT-02, FR-RPT-03)
const PDFDocument = require('pdfkit');
const path = require('path');

const MAROON = '#451010';
const YELLOW = '#FFC000';
const MUTED = '#7a6a5a';

// "PHP 1,500.00" - the PDF's built-in fonts have no ₱ sign
function php(n) {
  const v = Number(n || 0);
  const s = Math.abs(v).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (v < 0 ? '-' : '') + 'PHP ' + s;
}

function fmtDate(d) {
  return new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Draw a report and stream it to the response.
// sections: [{ title, columns: [{label, width, align}], rows: [[...]], total: [...] }]
function sendReport(res, filename, title, from, to, summary, sections) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
  doc.pipe(res);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;

  // header
  doc.rect(0, 0, doc.page.width, 70).fill(MAROON);
  doc.fillColor(YELLOW).font('Helvetica-Bold').fontSize(22).text('ARKILAHUB', left, 24);
  doc.fillColor('#F8F7DE').font('Helvetica').fontSize(9).text('Vehicle Rental Management System', left, 49);
  doc.fillColor(MAROON).font('Helvetica-Bold').fontSize(16).text(title, left, 90);
  doc.fillColor(MUTED).font('Helvetica').fontSize(10)
    .text(fmtDate(from + 'T00:00:00') + ' to ' + fmtDate(to + 'T00:00:00') + '   ·   Generated ' + fmtDate(new Date()), left, 112);

  // summary boxes
  let y = 138;
  const boxW = (width - 10 * (summary.length - 1)) / summary.length;
  summary.forEach((s, i) => {
    const x = left + i * (boxW + 10);
    doc.roundedRect(x, y, boxW, 50, 6).fill(i === 0 ? YELLOW : '#F8F7DE');
    doc.fillColor(MAROON).font('Helvetica').fontSize(8).text(s.label, x + 10, y + 9, { width: boxW - 20 });
    doc.font('Helvetica-Bold').fontSize(13).text(s.value, x + 10, y + 24, { width: boxW - 20 });
  });
  y += 70;

  sections.forEach((sec) => {
    if (y > doc.page.height - 120) { doc.addPage(); y = 40; }
    doc.fillColor(MAROON).font('Helvetica-Bold').fontSize(12).text(sec.title, left, y);
    y += 20;

    const drawRow = (cells, bold, fill) => {
      const h = 18;
      if (y > doc.page.height - 60) { doc.addPage(); y = 40; }
      if (fill) doc.rect(left, y - 4, width, h).fill(fill);
      let x = left;
      cells.forEach((c, i) => {
        const col = sec.columns[i];
        doc.fillColor(bold ? MAROON : '#222').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9)
          .text(String(c == null ? '' : c), x + 4, y, { width: col.width - 8, align: col.align || 'left', lineBreak: false, ellipsis: true });
        x += col.width;
      });
      y += h;
    };

    drawRow(sec.columns.map((c) => c.label.toUpperCase()), true, '#F3EFD9');
    if (!sec.rows.length) {
      doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('Nothing in this period.', left + 4, y);
      y += 18;
    }
    sec.rows.forEach((r) => drawRow(r, false));
    if (sec.total) drawRow(sec.total, true, '#FFF2C7');
    y += 16;
  });

  doc.fillColor(MUTED).font('Helvetica').fontSize(8)
    .text('ArkilaHub · this report was made by the system from recorded data.', left, doc.page.height - 50, { width, align: 'center' });
  doc.end();
}

module.exports = { sendReport, php, fmtDate };
