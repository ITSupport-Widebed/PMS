// lib/unit-qr.js (29 Dec 2026, Khairul): a QR code per unit, for housekeepers to scan on My Cleaning Tasks.
//   unitQr/{code}  { propertyId, unitId, unitCode, createdAt, createdBy, createdByName, disabled, disabledByName?, disabledAt? }
// A sticker holds <site>/u/<code>. Re-create adds a new code; older ones keep scanning until someone disables them.
// Codes are never deleted. Who may create and disable: the "Unit QR codes" tick (rules Draft 1.93).
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, serverTimestamp } from 'firebase/firestore';
import QRCode from 'qrcode';
import { db } from '@/lib/firebase.js';
import { can } from '@/lib/access.js';

export const canUnitQr = me => can(me, 'unitQr.view');

// 12 letters and digits, without the ones that look alike
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => CHARS[n % CHARS.length]).join('');
export const qrLink = code => `${location.origin}/u/${code}`;
// The code in what was scanned: our link (from any of our sites), else ''
export const codeFrom = text => /\/u\/([A-Za-z0-9]{12})\/?$/.exec(String(text || '').trim())?.[1] || '';
const millis = t => t?.toMillis?.() ?? Date.now();   // a code just made has no server time yet

// Newest first
export async function loadCodes(propertyId) {
  const snap = await getDocs(query(collection(db, 'unitQr'), where('propertyId', '==', propertyId)));
  return snap.docs.map(d => ({ ...d.data(), code: d.id })).sort((a, b) => millis(b.createdAt) - millis(a.createdAt));
}
export async function createCode(propertyId, unit, me) {
  const code = newCode();
  const data = { propertyId, unitId: unit.id, unitCode: String(unit.unitCode || '').slice(0, 60), disabled: false,
    createdBy: me.user.uid, createdByName: (me.name || '').slice(0, 120), createdAt: serverTimestamp() };
  await setDoc(doc(db, 'unitQr', code), data);
  return { ...data, code, createdAt: { toMillis: () => Date.now() } };
}
export async function disableCode(code, me) {
  const data = { disabled: true, disabledByName: (me.name || '').slice(0, 120), disabledAt: serverTimestamp() };
  await updateDoc(doc(db, 'unitQr', code), data);
  return data;
}
export async function getCode(code) {
  const snap = await getDoc(doc(db, 'unitQr', code));
  return snap.exists() ? snap.data() : null;
}

// ---------- Drawing ----------
// The dark squares as one SVG path, on a grid of `size`
export function qrShape(code) {
  const { modules } = QRCode.create(qrLink(code), { errorCorrectionLevel: 'M' });
  let path = '';
  for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { size: modules.size, path, dark: (x, y) => !!modules.get(y, x) };
}

// A PNG of one code, with the unit under it
export function qrPng(code, title, sub) {
  const q = qrShape(code), px = 16, pad = 4 * px, w = q.size * px + pad * 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = w + 70;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) g.fillRect(pad + x * px, pad + y * px, px, px);
  g.textAlign = 'center';
  g.font = 'bold 38px sans-serif'; g.fillText(title, w / 2, w, w - 20);
  g.font = '24px sans-serif'; g.fillText(sub, w / 2, w + 40, w - 20);
  return new Promise(done => c.toBlob(done, 'image/png'));
}

// Sticker labels on A4, 3 across and 4 down. items = [{ code, unitCode, propertyName }]
export async function labelsPdf(items) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 24, cw = (W - M * 2) / 3, ch = (H - M * 2) / 4, side = 130;
  const black = rgb(0, 0, 0), line = rgb(0.75, 0.75, 0.75);
  // Helvetica can't write every character; those print as "?"
  const safe = (f, s) => Array.from(String(s || '')).map(ch1 => { try { f.encodeText(ch1); return ch1; } catch { return '?'; } }).join('');
  let page;
  items.forEach((it, i) => {
    if (i % 12 === 0) page = pdf.addPage([W, H]);
    const x = M + (i % 3) * cw, top = H - M - Math.floor((i % 12) / 3) * ch;
    page.drawRectangle({ x, y: top - ch, width: cw, height: ch, borderColor: line, borderWidth: 0.5 });
    const q = qrShape(it.code), s = side / q.size, left = x + (cw - side) / 2, head = top - 18;
    for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) {
      if (q.dark(c, r)) page.drawRectangle({ x: left + c * s, y: head - (r + 1) * s, width: s + 0.05, height: s + 0.05, color: black });
    }
    const write = (text, f, size, y) => {
      let t = safe(f, text);
      while (t.length > 1 && f.widthOfTextAtSize(t, size) > cw - 12) t = t.slice(0, -1);
      page.drawText(t, { x: x + (cw - f.widthOfTextAtSize(t, size)) / 2, y, size, font: f, color: black });
    };
    write(it.unitCode, bold, 14, head - side - 20);
    write(it.propertyName, font, 9, head - side - 33);
  });
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
