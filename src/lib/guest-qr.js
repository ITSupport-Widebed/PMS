// lib/guest-qr.js (29 Dec 2026): for Portfolio > Guest QR: calls api/guest.js, draws, downloads and prints the codes.
import QRCode from 'qrcode';
import { auth } from '@/lib/firebase.js';

export async function guestCall(action, body = {}) {
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in again.');
  const token = await u.getIdToken();
  let r;
  try { r = await fetch('/api/guest', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action, ...body }) }); }
  catch { throw new Error('No connection. Check the internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `The server refused (${r.status}).`), { status: r.status });
  return j;
}

// Where the hostel app lives (widebedHostelApp): the address inside every printed code, and of the phone preview. '' = not set on this site.
// Fix VITE_GUEST_URL (Vercel) BEFORE printing: a printed code can't follow a later change of address. In dev: the hostel app's `npm run dev`.
export const GUEST_URL = (import.meta.env.VITE_GUEST_URL || (import.meta.env.DEV ? 'http://localhost:5180' : '')).replace(/\/$/, '');
export const guestLink = code => `${GUEST_URL}/g/${code}`;
export const isTestAddress = () => /^https?:\/\/(localhost|127\.|192\.168\.|10\.)/.test(GUEST_URL);

const make = code => QRCode.create(guestLink(code), { errorCorrectionLevel: 'M' }).modules;
// With the 4 empty squares all round that scanners need
export function qrSvg(code) {
  const q = make(code), w = q.size + 8;
  let path = '';
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${w} ${w}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${w}v${w}H0z"/><path d="${path}"/></svg>`;
}

export function downloadPng(code, name) {
  const q = make(code), n = q.size, cell = Math.ceil(1000 / (n + 8)), c = document.createElement('canvas');
  c.width = c.height = cell * (n + 8);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.get(y, x)) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png'); a.download = `Guest QR ${name}.png`.replace(/[\\/:*?"<>|]/g, '-'); a.click();
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// cards = [{ property, unit, code }]: four to an A4 page, printed from a hidden frame so the PMS screen itself is not printed
export function printCards(cards) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0'; f.title = 'QR cards to print';
  document.body.append(f);
  const d = f.contentDocument;
  d.open();
  d.write(`<!doctype html><title>Guest QR</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;font-family:Inter,"Segoe UI",sans-serif;color:#1B2330;display:grid;grid-template-columns:1fr 1fr;gap:8mm}
    section{height:128mm;border:.3mm solid #C9CED6;border-radius:5mm;padding:8mm;text-align:center;break-inside:avoid;display:flex;flex-direction:column;justify-content:space-between}h1{font-size:17pt;margin:0;line-height:1.15}p{margin:1mm 0 0;font-size:11pt}svg{width:62mm;height:62mm;margin:auto}small{font-size:8.5pt;overflow-wrap:anywhere}</style>
    ${cards.map(c => `<section><div><h1>${esc(c.property)}</h1><p>${esc(c.unit)}</p></div>${qrSvg(c.code)}<div><p><b>Scan for songs, movies, stay info and help</b></p><small>${esc(guestLink(c.code))}</small></div></section>`).join('')}`);
  d.close();
  f.contentWindow.onafterprint = () => f.remove();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); }, 100);
}
