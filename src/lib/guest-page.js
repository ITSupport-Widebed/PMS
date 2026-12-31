// lib/guest-page.js (29 Dec 2026): what staff set for the guest page behind a unit's QR code. Shared by the browser and api/guest.js, so no Firebase here.
// The page guests see is a separate app, widebedHostelApp. It reads these records: KEEP IN STEP with its src/lib/guest-page.js (keys, LANGS, CODE_OK).
//   guestPages/{propertyId}  what staff set (written only by api/guest.js):
//     langs ['en', ...]                                       English is always on
//     info { <lang>: { welcome, place, wifi, times, bus, rules } }   unitInfo { <unitId>: { <lang>: {...} } }   a unit's own text wins, field by field
//     priv { wpw, note }   unitPriv { <unitId>: {...} }       the Wi-Fi password and a note (parking); everyone who scans the unit's code sees them (31 Dec 2026)
//     codes { <unitId>: code }   rev (goes up on every save)  updatedBy, updatedByName, updatedAt
//   guestShared/media        { media [{ id, type 'songs' | 'movies', cat, title }], rev, updatedBy, updatedByName, updatedAt }
//     the songs and movies, one list for every property. id = the YouTube video id, cat = a key in CATS
//   guestShared/contacts     { contacts { cs | bus | fo: { no, hrs, wa } }, rev, updatedBy, updatedByName, updatedAt }   the numbers for every property
//     A property's own number in guestPages/{propertyId}.contacts (same shape) wins, contact by contact, together with its hours and WhatsApp tick
//     'bus' = Transport (it was only the shuttle bus at first; the key stays so nothing saved is lost)
//   guestShared/shop         { on, no, items [{ id, name, price, about, opts [..], img, out }], rev, updated* }   one shop for every property (31 Dec 2026)
//     no = the WhatsApp number orders go to (Procurement's person in charge). price in sen. opts = sizes or colours. out = sold out
//     An order is a WhatsApp message the guest sends: nothing is paid or kept here
//   guestShared/ads          { on, secs, skip, slides [{ id, img, name, go }], rev, updated* }   shown after every scan, in every property
//     secs = how long all slides together, skip = when Skip ad can be pressed. go = '' | 'shop' | a https address
//   guestImages/{id}         { type, data (base64), at, by }   the pictures of both; one that is no longer used is emptied
//   guestPhotos/{propertyId} { fileId, v, type, data }      a small copy (base64) of properties/{id}.photoFileId, made by api/guest.js: the hostel app can't open Drive
//   guestCodes/{code}        { propertyId, unitId, active, createdAt, createdBy }   a replaced code stays here with active false
import { can } from './access.js';

export const LANGS = { en: 'English', ms: 'Bahasa Melayu', zh: '中文', ta: 'தமிழ்', ja: '日本語' };
export const INFO = [
  { key: 'welcome', label: 'Welcome message' }, { key: 'place', label: 'About the property', help: 'One per line, such as Gym: Level 8, 7:00 am to 10:00 pm. Guests see each line with its own icon.' }, { key: 'wifi', label: 'Wi-Fi' }, { key: 'times', label: 'Check-in and check-out' },
  { key: 'bus', label: 'Transport', help: 'One per line: train, bus, shuttle, taxi or parking.' }, { key: 'rules', label: 'House rules' }
];
export const PRIVATE = [{ key: 'wpw', label: 'Wi-Fi password' }, { key: 'note', label: 'Note for the unit, such as parking' }];
export const CONTACTS = [{ key: 'cs', label: 'Customer service' }, { key: 'bus', label: 'Transport' }, { key: 'fo', label: 'Front office' }];
export const MEDIA = [{ key: 'songs', label: 'Songs' }, { key: 'movies', label: 'Movies' }];
// The category of a link, in the order guests see them. The hostel app has the translated names: add a new key there too (its guest-page.js and guest-words.js).
export const CATS = {
  songs: [{ key: 'emotional', label: 'Emotional' }, { key: 'party', label: 'Party' }, { key: 'workout', label: 'Workout' }, { key: 'chill', label: 'Chill' }, { key: 'other', label: 'Others' }],
  movies: [{ key: 'action', label: 'Action' }, { key: 'scifi', label: 'Sci-fi' }, { key: 'comedy', label: 'Comedy' }, { key: 'romance', label: 'Romance' }, { key: 'drama', label: 'Drama' }, { key: 'horror', label: 'Horror' }, { key: 'family', label: 'Family' }, { key: 'other', label: 'Others' }]
};
export const catOf = m => (CATS[m.type]?.some(c => c.key === m.cat) ? m.cat : 'other');
export const MAX = { info: 1500, priv: 300, phone: 30, hours: 80, title: 120, media: 200, items: 100, name: 80, about: 600, opts: 12, opt: 30, price: 9999999, slides: 6, secs: 60, link: 500 };

// Who may set guest pages: the same people as the check-in guide (lib/checkin.js canCheckIn), never the AI Agent
export const canGuestPage = me => !!me && !!me.role && me.role !== 'ai'
  && (['director', 'branchDirector', 'operations'].includes(me.role) || can(me, 'portfolio.view') || can(me, 'portfolio.edit'));

// No look-alikes (0 o, 1 l i): a code may have to be typed by hand
const CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const CODE_OK = /^[a-hjkmnp-z2-9]{10}$/;
export function newCode(random = n => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  let out = '';
  // 248 = 8 x 31: bytes above it would make the first letters more likely
  while (out.length < 10) for (const b of random(16)) if (b < 248 && out.length < 10) out += CHARS[b % 31];
  return out;
}

// The video id in a YouTube link, or ''
export function youtubeId(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol)) return '';
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0]
    : host === 'youtube.com' ? u.searchParams.get('v') || /^\/(?:shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[1] : '';
  return /^[\w-]{11}$/.test(id || '') ? id : '';
}
// International digits, as the hostel app dials them. 012-345 6789 -> 60123456789 (Malaysia when it starts with 0). '' = not a number
export function phoneDigits(no) {
  const s = String(no || '').trim(), d = s.replace(/\D/g, '');
  const full = !s.startsWith('+') && d.startsWith('0') ? '6' + d : d;
  return full.length >= 8 && full.length <= 15 ? full : '';
}

export const blankPage = () => ({
  langs: ['en', 'ms', 'zh'], info: {}, unitInfo: {}, priv: {}, unitPriv: {}, codes: {}, rev: 0, contacts: cleanContacts()
});

const text = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const filled = (src, keys, n) => Object.fromEntries(keys.map(({ key }) => [key, text(obj(src)[key], n)]).filter(([, v]) => v));
const nonEmpty = o => Object.fromEntries(Object.entries(o).filter(([, v]) => Object.keys(v).length));
const byLang = src => nonEmpty(Object.fromEntries(Object.keys(LANGS).map(l => [l, filled(obj(src)[l], INFO, MAX.info)])));
const ID_OK = /^[A-Za-z0-9_-]{1,120}$/;
const byUnit = (src, clean) => nonEmpty(Object.fromEntries(Object.entries(obj(src)).filter(([id]) => ID_OK.test(id)).map(([id, v]) => [id, clean(v)])));

// Only the fields staff may set, trimmed and capped. Never codes or rev.
export function cleanPage(p) {
  const s = obj(p), langs = Array.isArray(s.langs) ? s.langs : [];
  return {
    langs: Object.keys(LANGS).filter(l => l === 'en' || langs.includes(l)),
    info: byLang(s.info), unitInfo: byUnit(s.unitInfo, byLang),
    priv: filled(s.priv, PRIVATE, MAX.priv), unitPriv: byUnit(s.unitPriv, v => filled(v, PRIVATE, MAX.priv)),
    contacts: cleanContacts(s.contacts)
  };
}
// Contact numbers, a property's own or the shared ones; always with every key
export const cleanContacts = src => Object.fromEntries(CONTACTS.map(({ key }) => {
  const c = obj(obj(src)[key]);
  return [key, { no: text(c.no, MAX.phone), hrs: text(c.hrs, MAX.hours), wa: c.wa === true }];
}));
// Where the building is, from properties/{id}: its address and its pin on the Property Map. The hostel app has the same function.
export const placeOf = p => ({ address: [p?.info?.address, p?.info?.city].filter((v, i, all) => v && !(i && all[0]?.includes(v))).join(', '), lat: p?.location?.lat, lng: p?.location?.lng, approx: p?.location?.approx === true });
// The shared songs and movies
export const cleanMedia = list => (Array.isArray(list) ? list : []).filter(m => m && /^[\w-]{11}$/.test(m.id || '') && MEDIA.some(t => t.key === m.type))
  .slice(0, MAX.media).map(m => ({ id: m.id, type: m.type, cat: catOf(m), title: text(m.title, MAX.title) || 'Untitled video' }));
// ---- the shop and the ads, the same for every property ----
export const IMG_OK = /^[0-9a-f]{20}$/;
const img = v => (IMG_OK.test(v || '') ? v : ''), idOf = v => (/^[a-z0-9]{4,20}$/.test(v || '') ? v : '');
const whole = (v, min, max, usual) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : usual);
// '25', 'RM 25.5' -> 2500, 2550 sen; NaN = not a price
export function senOf(v) { const s = String(v ?? '').replace(/^\s*RM/i, '').replace(/[\s,]/g, ''); return /^\d{1,5}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN; }
export const money = sen => `RM ${(sen / 100).toFixed(2)}`;
export const cleanOpts = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map(o => text(o, MAX.opt)).filter(Boolean))].slice(0, MAX.opts);
export const cleanShop = s => ({
  on: obj(s).on === true, no: text(obj(s).no, MAX.phone),
  items: (Array.isArray(obj(s).items) ? s.items : []).filter(i => idOf(i?.id) && text(i.name, MAX.name) && Number.isInteger(i.price) && i.price > 0 && i.price <= MAX.price).slice(0, MAX.items)
    .map(i => ({ id: i.id, name: text(i.name, MAX.name), price: i.price, about: text(i.about, MAX.about), opts: cleanOpts(i.opts), img: img(i.img), out: i.out === true }))
});
// A https address, or ''
export function webLink(v) { try { const u = new URL(text(v, MAX.link)); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } }
export function cleanAds(a) {
  const s = obj(a), secs = whole(s.secs, 3, MAX.secs, 10);
  return { on: s.on === true, secs, skip: whole(s.skip, 0, secs, Math.min(5, secs)),
    slides: (Array.isArray(s.slides) ? s.slides : []).filter(x => idOf(x?.id) && img(x.img)).slice(0, MAX.slides).map(x => ({ id: x.id, img: x.img, name: text(x.name, MAX.name), go: x.go === 'shop' ? 'shop' : webLink(x.go) })) };
}
// Why guests don't see the shop, nor an ad's button to it; '' = they do
export function shopClosed(s) { return !s.on ? 'the shop is off' : !phoneDigits(s.no) ? 'the shop has no WhatsApp number' : !cleanShop(s).items.length ? 'the shop has no products' : ''; }
export function shopProblem(s) {
  if (s.no && !phoneDigits(s.no)) return 'The WhatsApp number for orders does not look right.';
  return s.on && !s.no ? 'Write the WhatsApp number that gets the orders first.' : '';
}
export const adsProblem = a => (a.on && !a.slides.length ? 'Add a picture first, or turn the ads off.' : '');
// What stops a save, in words for staff ('' = nothing)
export function contactsProblem(contacts) {
  const bad = CONTACTS.find(c => contacts[c.key].no && !phoneDigits(contacts[c.key].no));
  return bad ? `The ${bad.label} number does not look right.` : '';
}
