// lib/qr-layout.js (29 Dec 2026, Khairul): where QR labels go on an A4 page for a chosen QR size. All in millimetres.
// w and h are the width and height of the QR itself, chosen separately. Used by the print preview and by the PDF, so both agree.
export const A4 = Object.freeze({ w: 210, h: 297 });
export const MIN_MM = 20, MAX_MM = 180;   // smaller is hard to scan; larger does not fit A4
const MARGIN = 8, SIDE = 4, TOP = 4, TEXT = 14, MIN_CELL = 40;   // the cell: white space round the square, unit and property below

export const validSize = mm => Number.isFinite(mm) && mm >= MIN_MM && mm <= MAX_MM;

export function qrLayout(w, h = w) {
  const cw = Math.max(w + SIDE * 2, MIN_CELL), ch = h + TOP + TEXT;
  const cols = Math.max(1, Math.floor((A4.w - MARGIN * 2) / cw)), rows = Math.max(1, Math.floor((A4.h - MARGIN * 2) / ch));
  return { cw, ch, cols, rows, per: cols * rows, top: TOP, x0: (A4.w - cols * cw) / 2, y0: MARGIN };
}
// The top left corner of label i on its page, from the page's top left
export function cellAt(l, i) {
  const n = i % l.per;
  return { x: l.x0 + (n % l.cols) * l.cw, y: l.y0 + Math.floor(n / l.cols) * l.ch };
}
