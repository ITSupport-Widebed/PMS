// lib/wifi-paste.js (30 Dec 2026): for Portfolio > Guest QR > Paste Wi-Fi: reads the cells staff copied from Excel or Google Sheets and finds the unit of each row.
// Nothing here is saved or sent: WifiDialog.vue shows the result first.
import { MAX } from './guest-page.js';

// Copied cells: a tab between columns, a line per row. Quotes only mean something round a cell with a tab or a line break in it,
// so a password that starts with a quote stays as it is.
export function cells(text) {
  const s = String(text || '').replace(/\r\n?/g, '\n'), rows = [[]];
  for (let i = 0; i <= s.length;) {
    const quoted = s[i] === '"' && /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(s.slice(i));
    const isQuoted = quoted && /[\t\n]/.test(quoted[1]);
    const raw = isQuoted ? quoted[0] : /^[^\t\n]*/.exec(s.slice(i))[0];
    rows.at(-1).push((isQuoted ? quoted[1].replace(/""/g, '"') : raw).trim());
    i += raw.length;
    if (s[i] === '\n') rows.push([]);
    i++;
  }
  return rows.filter(r => r.some(Boolean));
}

const HEADS = {
  password: /^(wi-?fi|network|internet).*(pass|pw|密码)|^(password|passcode|pw)$/i,
  name: /^(wi-?fi|network|internet).*(user|name|id)|^(ssid|network|wi-?fi)$/i,
  unit: /^unit/i, property: /^property/i
};
const EMPTY = /^(-+|n\/?a|nil|none|tbc|pending)$/i, NO_WIFI = /^no (internet|wi-?fi)$/i;
// -> { rows: [{ line, property, unit, name, password, noWifi }], error }. With the header row the columns may be in any order; without it: property, unit, name, password
export function readRows(text) {
  const all = cells(text), head = {};
  if (!all.length) return { rows: [], error: 'Nothing was pasted. Copy the cells in Excel first.' };
  const at = all.findIndex(r => r.some(c => HEADS.unit.test(c)) && r.some(c => HEADS.password.test(c)));
  if (at >= 0) all[at].forEach((c, i) => { const k = Object.keys(HEADS).find(key => HEADS[key].test(c)); if (k && head[k] === undefined) head[k] = i; });
  else {
    const n = Math.max(...all.map(r => r.length));
    if (n === 4) Object.assign(head, { property: 0, unit: 1, name: 2, password: 3 });
    else return { rows: [], error: 'Copy the header row too, so the Unit Number and WiFi Passcode columns can be found.' };
  }
  const rows = all.slice(at + 1).map((r, i) => {
    const of = k => r[head[k]] || '', value = v => (EMPTY.test(v) || NO_WIFI.test(v) ? '' : v);
    return { line: i, property: of('property'), unit: of('unit'), name: value(of('name')), password: value(of('password')), noWifi: NO_WIFI.test(of('name')) || NO_WIFI.test(of('password')) };
  }).filter(r => r.unit);
  return { rows, error: rows.length ? '' : 'No units were found in those cells.' };
}

// Excel copies what it shows: a long number may be cut to 1.23E+11 or ####, and that is not the password
export const cutShort = p => /^\d(\.\d+)?E\+\d+$/i.test(p) || /^#{3,}$/.test(p) || p.length > MAX.priv;

// 'DM 07-10', 'DM 0710' and 'DM 0710 (2 BR)' are one unit. Two keys: with the property's letters in front, and without
function keys(code) {
  const s = String(code).replace(/\(.*?\)|\*/g, ' ').toUpperCase().trim().replace(/\s*-\s*/g, '-');
  const key = v => v.replace(/(?<!\d)\d(?!\d)/g, '0$&').replace(/[\s-]/g, '');
  return [...new Set([key(s), key(s.replace(/^\S+\s+(?=.*\d)/, ''))])].filter(Boolean);
}
const COMMON = new Set(['the', 'suite', 'suites', 'serviced', 'service', 'residence', 'residences', 'residency', 'place', 'br', 'bed', 'room', 'kl', 'klcc', 'jln', 'jalan', 'at', 'with', 'studio', 'apartment']);
const words = s => new Set(String(s).toLowerCase().replace(/['’]\s*/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !COMMON.has(w)));
const shared = (a, b) => { const w = words(b); return [...words(a)].filter(x => w.has(x)).length; };

// units = [{ id, unitCode, propertyId, property }] of every property. Returns a function: row -> its unit, or null when there is none or more than one it could be
export function unitFinder(units) {
  const byKey = new Map();
  for (const u of units) for (const k of keys(u.unitCode)) byKey.set(k, [...(byKey.get(k) || []), u]);
  return row => {
    let hits = [...new Set(keys(row.unit).flatMap(k => byKey.get(k) || []))];
    if (row.property) {
      const best = Math.max(0, ...hits.map(u => shared(row.property, u.property)));
      hits = best ? hits.filter(u => shared(row.property, u.property) === best) : [];
    }
    if (hits.length > 1) { const full = keys(row.unit)[0], exact = hits.filter(u => keys(u.unitCode)[0] === full); if (exact.length) hits = exact; }
    return hits.length === 1 ? hits[0] : null;
  };
}

// What saving a row does to its unit. page = that property's guest page. text = the Wi-Fi line guests read before sign-in, only where there is none yet
export function planOf(row, unitId, page) {
  const old = page.unitPriv[unitId]?.wpw || '', has = page.unitInfo[unitId]?.en?.wifi || page.info.en?.wifi;
  const name = /^unit no\.?$/i.test(row.name) ? 'your unit number' : row.name;
  const text = has ? '' : row.noWifi ? 'There is no Wi-Fi in this unit.' : name ? `Network name: ${name}` : '';
  const password = row.password && row.password !== old ? row.password : '';
  return { password, text, state: password ? (old ? 'replace' : 'new') : text ? 'text' : row.password ? 'same' : 'none' };
}
export function applyPlan(page, unitId, { password, text }) {
  if (password) page.unitPriv[unitId] = { ...page.unitPriv[unitId], wpw: password };
  if (text) { const u = page.unitInfo[unitId] ??= {}; u.en = { ...u.en, wifi: text }; }
}
