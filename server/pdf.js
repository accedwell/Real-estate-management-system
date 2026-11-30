// PDF reports (replaces OpenPDF): A4 page, centred title, optional grey subtitle, and a
// bordered table with a grey header row. Long cell text wraps; tables continue on new pages.
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");

const A4 = [595.28, 841.89];
const MARGIN = 36;

async function tablePdf({ title, subtitle = null, headers, rows, widthPercent = 100, fontSize = 10, headerPadding = 4 }) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setProducer("REMS");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Standard PDF fonts only cover Windows-1252; replace anything else so export never fails.
  const clean = (f, s) =>
    Array.from(String(s == null ? "" : s).replace(/[\r\n\t]+/g, " "))
      .map((ch) => {
        try { f.encodeText(ch); return ch; } catch { return "?"; }
      })
      .join("");

  const wrap = (f, size, text, width) => {
    const words = clean(f, text).split(" ");
    const lines = [];
    let line = "";
    for (const w of words) {
      const tryLine = line ? line + " " + w : w;
      if (f.widthOfTextAtSize(tryLine, size) <= width) { line = tryLine; continue; }
      if (line) lines.push(line);
      // a single word wider than the cell: break it by characters
      let word = w;
      while (f.widthOfTextAtSize(word, size) > width && word.length > 1) {
        let i = word.length;
        while (i > 1 && f.widthOfTextAtSize(word.slice(0, i), size) > width) i--;
        lines.push(word.slice(0, i));
        word = word.slice(i);
      }
      line = word;
    }
    lines.push(line);
    return lines;
  };

  const usable = A4[0] - MARGIN * 2;
  const tableWidth = (usable * widthPercent) / 100;
  const left = MARGIN + (usable - tableWidth) / 2;
  const colW = tableWidth / headers.length;
  const pad = 2;

  let page = doc.addPage(A4);
  let y = A4[1] - MARGIN;

  // Title
  const tSize = 18;
  const t = clean(bold, title);
  y -= tSize;
  page.drawText(t, { x: (A4[0] - bold.widthOfTextAtSize(t, tSize)) / 2, y, size: tSize, font: bold });
  if (subtitle) {
    const st = clean(font, subtitle);
    y -= 10 + 12;
    page.drawText(st, { x: (A4[0] - font.widthOfTextAtSize(st, 12)) / 2, y, size: 12, font, color: rgb(0.5, 0.5, 0.5) });
  }
  y -= 20;

  const drawRow = (cells, f, size, padding, fill) => {
    const wrapped = cells.map((c) => wrap(f, size, c, colW - padding * 2));
    const h = Math.max(...wrapped.map((l) => l.length)) * size * 1.2 + padding * 2 + 2;
    if (y - h < MARGIN) {
      page = doc.addPage(A4);
      y = A4[1] - MARGIN;
    }
    wrapped.forEach((lines, i) => {
      const x = left + i * colW;
      page.drawRectangle({
        x, y: y - h, width: colW, height: h,
        borderColor: rgb(0, 0, 0), borderWidth: 0.5,
        color: fill || undefined,
      });
      lines.forEach((ln, j) => {
        page.drawText(ln, { x: x + padding, y: y - padding - size - j * size * 1.2, size, font: f });
      });
    });
    y -= h;
  };

  drawRow(headers, bold, 12, Math.max(headerPadding, pad), rgb(230 / 255, 230 / 255, 230 / 255));
  for (const r of rows) drawRow(r, font, fontSize, pad, null);

  return Buffer.from(await doc.save());
}

module.exports = { tablePdf };
