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
// Pictures of the shop and the ads: kept by api/guest.js, shown by the hostel app. A new one is shown from memory
const fresh = new Map();
export const imageUrl = id => fresh.get(id) || `${GUEST_URL}/api/guest?image=${id}`;
export async function keepImage(propertyId, data) { const { id } = await guestCall('image', { propertyId, data }); fresh.set(id, data); return id; }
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
export const PER_PAGE = 4;
// cards = [{ property, unit, code, wifi }]; wifi = guests find Wi-Fi details behind it, so the card says so first. The A4 pages, four cards on each. PrintDialog.vue shows this document and prints it:
// on screen the pages are grey-backed sheets made to fit the window (--fit, set by the dialog); on paper only the cards.
export function cardsHtml(cards) {
  const rings = `<svg class="r" viewBox="0 0 240 240" aria-hidden="true">${Array.from({ length: 11 }, (_, i) => `<circle cx="120" cy="120" r="${10 + i * 10}"/>`).join('')}</svg>`;
  const words = c => (c.wifi ? ['Scan for Wi-Fi', 'Imbas untuk Wi-Fi', '扫码获取 Wi-Fi'] : ['Scan for your stay info', 'Imbas untuk maklumat penginapan', '扫码查看入住信息']);
  const card = c => { const [en, ms, zh] = words(c); return `<section><header>${rings}<img src="/logo-mark.png" alt="Widebed"><div><h1>${esc(c.property)}</h1><p>${esc(c.unit)}</p></div></header>${qrSvg(c.code)}<footer><h2>${en}</h2><p>${ms}<br><span lang="zh">${zh}</span></p><p class="m">${c.wifi ? 'Stay info, transport, songs, movies and help' : 'Transport, songs, movies and help'}</p><small>${esc(guestLink(c.code))}</small></footer></section>`; };
  const pages = Array.from({ length: Math.ceil(cards.length / PER_PAGE) }, (_, i) => `<main>${cards.slice(i * PER_PAGE, (i + 1) * PER_PAGE).map(card).join('')}</main>`);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Guest QR</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;font-family:Inter,"Segoe UI",sans-serif;color:#1B2330}
    main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm;align-content:start}main+main{break-before:page}
    section{height:128mm;border:.3mm solid #C9CED6;border-radius:5mm;overflow:hidden;text-align:center;break-inside:avoid;display:flex;flex-direction:column;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    header{position:relative;overflow:hidden;display:flex;align-items:center;gap:4mm;min-height:27mm;padding:4mm 6mm;background:#4B1528;color:#fff;text-align:left}header img{position:relative;flex:none;width:16mm;height:16mm;padding:1mm;border-radius:50%;background:#fff}header div{position:relative;min-width:0}
    .r{position:absolute;right:-22mm;bottom:-26mm;width:64mm;height:64mm;fill:none;stroke:#E9B9A6;stroke-opacity:.4}
    h1{font-size:15pt;margin:0;line-height:1.15;overflow-wrap:anywhere}h2{margin:0;font-size:17pt;line-height:1.15;color:#4B1528}p{margin:.8mm 0 0;font-size:10.5pt;line-height:1.3;text-wrap:balance}header p{font-size:13pt;color:#F0C9B8}.m{font-size:9pt;color:#64565B}
    section>svg{flex:none;width:58mm;height:58mm;margin:auto}footer{padding:0 6mm 5mm}small{display:block;margin-top:1mm;font-size:7.5pt;color:#64565B;overflow-wrap:anywhere}
    @media screen{body{background:#E5E7EB;padding:8mm;width:226mm;zoom:var(--fit,.6)}main{width:210mm;height:297mm;padding:12mm;background:#fff;box-shadow:0 1mm 4mm rgba(0,0,0,.18)}main+main{margin-top:8mm}}</style>${pages.join('')}</html>`;
}
