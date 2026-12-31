// Portfolio > Guest QR: lib/guest-page.js and api/guest.js against a small in-memory Firestore.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { cleanMedia, youtubeId, phoneDigits, newCode, CODE_OK, cleanPage, canGuestPage, cleanShop, shopProblem, shopClosed, cleanAds, adsProblem, senOf } from '../guest-page.js';
import { navFor } from '../../nav.js';

describe('guest-page', () => {
  it('reads the video id from YouTube links only', () => {
    const id = 'aqz-KE-bpKQ';
    for (const l of [`https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}?si=x`, `https://m.youtube.com/shorts/${id}`, `https://music.youtube.com/watch?v=${id}`]) expect(youtubeId(l)).toBe(id);
    for (const l of ['', 'hello', `https://evil.com/watch?v=${id}`, `https://youtube.com.evil.com/watch?v=${id}`, `javascript:alert(1)//youtu.be/${id}`, 'https://youtu.be/short']) expect(youtubeId(l)).toBe('');
  });
  it('makes international numbers', () => {
    expect(phoneDigits('012-345 6789')).toBe('60123456789');
    expect(phoneDigits('+65 6123 4567')).toBe('6561234567');
    expect(phoneDigits('ask us')).toBe('');
  });
  it('makes codes that pass their own check', () => { for (let i = 0; i < 200; i++) expect(newCode()).toMatch(CODE_OK); });
  it('drops unknown fields, languages and videos', () => {
    const c = cleanPage({ langs: ['xx', 'zh'], info: { en: { welcome: ' Hi ', bad: 'x' }, xx: { welcome: 'x' } }, codes: { u: 'x' }, rev: 9 });
    expect(c.langs).toEqual(['en', 'zh']); expect(c.info).toEqual({ en: { welcome: 'Hi' } }); expect(c.media).toBeUndefined();
    expect(cleanMedia([{ id: '../../evil', type: 'songs' }, { id: 'aqz-KE-bpKQ', type: 'movies', title: 'A' }])).toHaveLength(1); expect(cleanMedia(null)).toEqual([]);
    expect(c).not.toHaveProperty('codes'); expect(c).not.toHaveProperty('rev');
  });
  it('keeps a known category for its own list, else Others', () => {
    const media = [['songs', 'party'], ['songs', 'action'], ['movies', 'action'], ['movies', undefined]].map(([type, cat], i) => ({ id: `aqz-KE-bpK${i}`, type, cat }));
    expect(cleanMedia(media).map(m => m.cat)).toEqual(['party', 'other', 'action', 'other']);
  });
  it('reads prices, and drops products and pictures that are not right', () => {
    expect(['25', 'RM 39.9', '1,200.50', ' 0.05 '].map(senOf)).toEqual([2500, 3990, 120050, 5]); for (const v of ['', 'abc', '-1', '1.234', null]) expect(senOf(v)).toBeNaN();
    const img = 'a'.repeat(20), s = cleanShop({ on: 1, no: ' 012 ', items: [{ id: 'item1', name: ' Mug ', price: 2500, opts: ['S', 'S', ''], img, x: 1 }, { id: 'item2', name: 'Free', price: 0 }, { id: '../x', name: 'A', price: 1 }, null] });
    expect(s).toEqual({ on: false, no: '012', items: [{ id: 'item1', name: 'Mug', price: 2500, about: '', opts: ['S'], img, out: false }] });
    expect(shopProblem({ on: true, no: '' })).toBeTruthy(); expect(shopProblem({ on: false, no: 'ask' })).toBeTruthy(); expect(shopProblem({ on: true, no: '012-345 6789' })).toBe(''); expect(shopProblem(cleanShop())).toBe('');
    const item = { id: 'abcdefgh', name: 'Mug', price: 2500 }, open = { on: true, no: '012-345 6789', items: [item] };
    expect(shopClosed(open)).toBe(''); expect(shopClosed({ ...open, on: false })).toMatch(/off/); expect(shopClosed({ ...open, no: '' })).toMatch(/number/); expect(shopClosed({ ...open, items: [] })).toMatch(/products/);
  });
  it('keeps the times of the ads in their limits and only safe links', () => {
    const img = 'b'.repeat(20), slide = go => ({ id: 'slide1', img, name: 'A', go });
    expect(cleanAds()).toEqual({ on: false, secs: 10, skip: 5, slides: [] }); expect(cleanAds({ secs: 999, skip: 999 })).toMatchObject({ secs: 60, skip: 60 }); expect(cleanAds({ secs: 1, skip: -4 })).toMatchObject({ secs: 3, skip: 0 });
    expect(cleanAds({ slides: ['shop', 'https://a.com/x', 'http://a.com', 'javascript:alert(1)', ''].map(slide) }).slides.map(s => s.go)).toEqual(['shop', 'https://a.com/x', '', '', '']);
    expect(cleanAds({ slides: [{ id: 'slide1', img: '../x' }] }).slides).toEqual([]); expect(adsProblem({ on: true, slides: [] })).toBeTruthy(); expect(adsProblem({ on: false, slides: [] })).toBe('');
  });
  it('lets the check-in guide people in, never the AI Agent', () => {
    expect(canGuestPage({ role: 'operations', perms: [] })).toBe(true); expect(canGuestPage({ role: 'marketing', perms: null })).toBe(true);
    expect(canGuestPage({ role: 'it', perms: null })).toBe(false); expect(canGuestPage({ role: 'ai', perms: ['portfolio.view'] })).toBe(false);
  });
});

it('shows Guest QR in the sidebar only to people who may use it', () => {
  const has = me => navFor(me).some(g => g.items.some(i => i.to === '/Portfolio/guest-qr'));
  for (const role of ['director', 'branchDirector', 'operations', 'finance', 'marketing']) expect(has({ role, perms: null })).toBe(true);
  for (const role of ['it', 'hr', 'housekeeping']) expect(has({ role, perms: null })).toBe(false);
});

// ---- api/guest.js ----
let docs, handler;
const dec = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'integerValue' in v ? Number(v.integerValue) : Object.values(v)[0];
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'string' ? { stringValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const json = (status, body) => new Response(JSON.stringify(body), { status });
async function fakeFetch(url, init = {}) {
  url = String(url);
  const body = init.body && typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : null;
  if (url.includes('oauth2')) return json(200, { access_token: 't', expires_in: 3600 });
  if (url.includes('identitytoolkit')) return body.idToken === 'nobody' ? json(400, {}) : json(200, { users: [{ localId: body.idToken }] });
  if (url.endsWith(':beginTransaction')) return json(200, { transaction: 'x' });
  if (url.endsWith(':commit')) {
    for (const { update, updateMask } of body.writes) {
      const path = update.name.split('/documents/')[1], data = dec({ mapValue: { fields: update.fields } });
      docs[path] = updateMask ? { ...(docs[path] || {}), ...data } : data;
    }
    return json(200, {});
  }
  const path = decodeURIComponent(url.split('/documents/')[1].split('?')[0]);
  return docs[path] ? json(200, { fields: enc(docs[path]).mapValue.fields }) : json(404, {});
}
const call = async (body, as) => {
  let out = {};
  await handler({ method: 'POST', headers: as ? { authorization: `Bearer ${as}` } : {}, body: JSON.stringify(body) },
    { setHeader() {}, status(s) { out.status = s; return this; }, json(j) { Object.assign(out, j); return this; } });
  return out;
};

describe('api/guest', () => {
  beforeEach(async () => {
    vi.resetModules();
    process.env.FIREBASE_ADMIN_JSON = JSON.stringify({ client_email: 'a@b', project_id: 'p', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) });
    process.env.FIREBASE_API_KEY = 'k';
    vi.stubGlobal('fetch', fakeFetch);
    docs = { 'users/dir': { role: 'director', displayName: 'Dee' }, 'users/ops': { role: 'operations', properties: ['p1'] }, 'users/it': { role: 'it', properties: ['p1'] }, 'users/off': { role: 'director', active: false },
      'properties/p1': { name: 'Cove' }, 'properties/p2': { name: 'Other' }, 'units/u1': { propertyId: 'p1', unitCode: 'A-1' }, 'units/u2': { propertyId: 'p1', unitCode: 'A-2' }, 'units/x1': { propertyId: 'p2', unitCode: 'X' } };
    handler = (await import('../../../api/guest.js')).default;
  });
  afterEach(() => { vi.unstubAllGlobals(); for (const k of ['FIREBASE_ADMIN_JSON', 'FIREBASE_API_KEY']) delete process.env[k]; });
  const page = { langs: ['en', 'ms'], info: { en: { welcome: 'Hello' } }, priv: { wpw: 'pw-123' } };

  it('lets only allowed staff in, on their own properties', async () => {
    expect((await call({ action: 'load', propertyId: 'p1' })).status).toBe(401);
    expect((await call({ action: 'load', propertyId: 'p1' }, 'nobody')).status).toBe(401);
    for (const [who, pid, want] of [['dir', 'p2', 200], ['ops', 'p1', 200], ['ops', 'p2', 403], ['it', 'p1', 403], ['off', 'p1', 403]]) {
      expect((await call({ action: 'load', propertyId: pid }, who)).status).toBe(want);
      expect((await call({ action: 'codes', propertyId: pid, unitIds: [pid === 'p1' ? 'u1' : 'x1'] }, who)).status).toBe(want);
    }
  });
  it('makes a code once, keeps it through a save, and stops it when replaced', async () => {
    const { codes } = await call({ action: 'codes', propertyId: 'p1', unitIds: ['u1', 'u2'] }, 'ops');
    expect(docs[`guestCodes/${codes.u1}`]).toMatchObject({ propertyId: 'p1', unitId: 'u1', active: true });
    expect((await call({ action: 'save', propertyId: 'p1', rev: 0, page }, 'ops')).page.codes).toEqual(codes);
    expect((await call({ action: 'codes', propertyId: 'p1', unitIds: ['u1'] }, 'ops')).codes.u1).toBe(codes.u1);
    const next = (await call({ action: 'codes', propertyId: 'p1', unitIds: ['u1'], replace: true }, 'ops')).codes;
    expect(next.u1).not.toBe(codes.u1); expect(next.u2).toBe(codes.u2);
    expect(docs[`guestCodes/${codes.u1}`]).toMatchObject({ unitId: 'u1', active: false }); expect(docs[`guestCodes/${next.u1}`].active).toBe(true);
    expect(docs['guestPages/p1'].info.en.welcome).toBe('Hello');
  });
  it('deletes one code and leaves the others, and the unit can get a new one', async () => {
    const { codes } = await call({ action: 'codes', propertyId: 'p1', unitIds: ['u1', 'u2'] }, 'ops');
    expect((await call({ action: 'remove', propertyId: 'p2', unitIds: ['x1'] }, 'ops')).status).toBe(403);
    expect((await call({ action: 'remove', propertyId: 'p1', unitIds: ['u1'] }, 'it')).status).toBe(403);
    expect((await call({ action: 'remove', propertyId: 'p1', unitIds: ['u1'] }, 'ops')).codes).toEqual({ u2: codes.u2 });
    expect(docs['guestPages/p1'].codes).toEqual({ u2: codes.u2 });
    expect(docs[`guestCodes/${codes.u1}`]).toMatchObject({ unitId: 'u1', active: false, removedBy: 'ops' }); expect(docs[`guestCodes/${codes.u2}`].active).toBe(true);
    expect((await call({ action: 'remove', propertyId: 'p1', unitIds: ['u1'] }, 'ops')).status).toBe(200);
    expect((await call({ action: 'codes', propertyId: 'p1', unitIds: ['u1'] }, 'ops')).codes.u1).not.toBe(codes.u1);
    expect((await call({ action: 'remove', propertyId: 'p1', unitIds: [] }, 'ops')).status).toBe(400);
    expect((await call({ action: 'remove', propertyId: 'p1', unitIds: ['u1', 'u2', 'gone'] }, 'ops')).codes).toEqual({});
    expect(docs[`guestCodes/${codes.u2}`].active).toBe(false);
  });
  it('keeps one song and movie list for every property', async () => {
    const media = [{ id: 'aqz-KE-bpKQ', type: 'songs', cat: 'party', title: 'A' }];
    expect((await call({ action: 'saveMedia', propertyId: 'p2', rev: 0, media }, 'ops')).status).toBe(403);
    expect((await call({ action: 'saveMedia', propertyId: 'p1', rev: 0, media }, 'it')).status).toBe(403);
    expect((await call({ action: 'saveMedia', propertyId: 'p1', rev: 0, media }, 'ops')).shared).toEqual({ media, rev: 1 });
    expect((await call({ action: 'load', propertyId: 'p2' }, 'dir')).shared).toEqual({ media, rev: 1 });
    expect((await call({ action: 'saveMedia', propertyId: 'p1', rev: 0, media: [] }, 'ops')).status).toBe(412);
    expect(docs['guestShared/media'].media).toEqual(media); expect(docs['guestPages/p1']).toBeUndefined();
  });
  it('keeps one shop and one set of ads, with their pictures', async () => {
    const jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]).toString('base64'), image = (data, as = 'ops') => call({ action: 'image', propertyId: 'p1', data }, as);
    expect((await image(jpg, 'it')).status).toBe(403); for (const bad of ['', 'data:text/html;base64,PGI+', 'data:image/jpeg;base64,PHN2Zz4=', null]) expect((await image(bad)).status).toBe(400);
    const { id: img } = await image(jpg), { id: two } = await image(jpg); expect(img).toMatch(/^[0-9a-f]{20}$/); expect(docs[`guestImages/${img}`]).toMatchObject({ type: 'image/jpeg', by: 'ops' });
    const shop = { on: true, no: '012-345 6789', items: [{ id: 'item1', name: 'Mug', price: 2500, about: '', opts: [], img, out: false }] }, save = (o, rev = 0, as = 'ops') => call({ action: 'saveShop', propertyId: 'p1', rev, shop: { ...shop, ...o } }, as);
    expect((await save({ no: '' })).status).toBe(400); expect((await save({}, 0, 'it')).status).toBe(403); expect((await save({})).shop).toEqual({ shop, rev: 1 }); expect((await save({})).status).toBe(412);
    const ads = { on: true, secs: 10, skip: 5, slides: [{ id: 'slide1', img: two, name: 'Promo', go: 'shop' }] }, saveAds = (o, rev) => call({ action: 'saveAds', propertyId: 'p1', rev, ads: { ...ads, ...o } }, 'ops');
    expect((await saveAds({ slides: [] }, 0)).status).toBe(400); expect((await saveAds({}, 0)).ads).toEqual({ ads, rev: 1 });
    const other = await call({ action: 'load', propertyId: 'p2' }, 'dir'); expect(other.shop).toEqual({ shop, rev: 1 }); expect(other.ads).toEqual({ ads, rev: 1 });
    await save({ no: '013-345 6789' }, 1); expect(docs[`guestImages/${img}`].data).toBeTruthy();
    await save({ items: [] }, 2); expect(docs[`guestImages/${img}`].data).toBeUndefined(); expect(docs[`guestImages/${two}`].data).toBeTruthy();   // the picture of a deleted product is emptied
    expect((await saveAds({ on: false }, 1)).ads.ads.on).toBe(false);
  });
  it('refuses a unit of another property', async () => { expect((await call({ action: 'codes', propertyId: 'p1', unitIds: ['x1'] }, 'dir')).status).toBe(400); });
  it('does not overwrite someone else\'s save', async () => {
    expect((await call({ action: 'save', propertyId: 'p1', rev: 0, page }, 'dir')).page.rev).toBe(1);
    const late = await call({ action: 'save', propertyId: 'p1', rev: 0, page }, 'ops');
    expect(late.status).toBe(412); expect(late.error).toContain('Dee');
  });
  it('keeps contact numbers for every property, and a property\'s own', async () => {
    const save = (more, as = 'ops') => call({ action: 'saveContacts', propertyId: 'p1', rev: 0, contacts: { fo: { no: '06-123 4567', wa: true, bad: 1 } }, ...more }, as);
    const none = { no: '', hrs: '', wa: false }, all = { cs: none, bus: none, fo: { no: '06-123 4567', hrs: '', wa: true } };
    docs['guestPages/p1'] = { langs: ['en'], info: {}, contacts: { cs: { no: '012-345 6789' } }, rev: 3 };
    const first = await call({ action: 'load', propertyId: 'p1' }, 'ops');
    expect(first.contacts).toEqual({ contacts: { cs: none, bus: none, fo: none }, rev: 0 }); expect(first.page.contacts).toEqual({ cs: { ...none, no: '012-345 6789' }, bus: none, fo: none });
    expect((await save({ propertyId: 'p2' })).status).toBe(403); expect((await save({}, 'it')).status).toBe(403);
    expect((await save({ contacts: { bus: { no: 'ask' } } })).error).toContain('Transport'); expect(docs['guestShared/contacts']).toBeUndefined();
    expect((await save()).contacts).toEqual({ contacts: all, rev: 1 });
    expect((await call({ action: 'load', propertyId: 'p2' }, 'dir')).contacts).toEqual({ contacts: all, rev: 1 });
    expect((await save()).status).toBe(412);
    // An older PMS page sends no numbers: the property's own stay
    const kept = await call({ action: 'save', propertyId: 'p1', rev: 3, page }, 'ops'); expect(docs['guestPages/p1'].contacts.cs.no).toBe('012-345 6789'); expect(kept.page.contacts.cs.no).toBe('012-345 6789');
    expect((await call({ action: 'save', propertyId: 'p1', rev: 4, page: { ...page, contacts: { fo: { no: 'ask' } } } }, 'ops')).error).toContain('Front office');
    const own = await call({ action: 'save', propertyId: 'p1', rev: 4, page: { ...page, contacts: { fo: { no: '03-1111 2222' } } } }, 'ops');
    expect(own.page.contacts).toEqual({ cs: none, bus: none, fo: { ...none, no: '03-1111 2222' } }); expect(docs['guestShared/contacts'].contacts).toEqual(all);
  });
  it('copies the building photo once, again after a change, and opens without it when Drive fails', async () => {
    const drive = await import('../../../api/drive.js'); expect(await drive.buildingPhoto('../x').catch(e => e.status)).toBe(400);
    vi.resetModules();
    const copy = vi.fn(async id => { if (id === 'bad') throw new Error('Drive'); return { type: 'image/webp', data: `data-${id}` }; });
    vi.doMock('../../../api/drive.js', () => ({ buildingPhoto: copy, applicationDrive: null })); handler = (await import('../../../api/guest.js')).default; vi.doUnmock('../../../api/drive.js');
    docs['properties/p1'] = { name: 'Cove', photoFileId: 'f1', info: { address: '1 Road, Melaka', city: 'Melaka' }, location: { lat: 2, lng: 102 } };
    const load = async () => (await call({ action: 'load', propertyId: 'p1' }, 'ops')).place;
    expect(await load()).toEqual({ address: '1 Road, Melaka', lat: 2, lng: 102, approx: false, hasPhoto: true, photo: 'data:image/webp;base64,data-f1' });
    await load(); expect(copy).toHaveBeenCalledTimes(1); expect(docs['guestPhotos/p1']).toMatchObject({ fileId: 'f1', data: 'data-f1' });
    docs['properties/p1'].photoFileId = 'f2'; expect((await call({ action: 'photo', propertyId: 'p1' }, 'ops')).photo).toContain('data-f2');
    expect((await call({ action: 'photo', propertyId: 'p2' }, 'ops')).status).toBe(403);
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    docs['properties/p1'].photoFileId = 'bad'; expect(await load()).toMatchObject({ photo: '', hasPhoto: true });
    delete docs['properties/p1'].photoFileId; expect((await load()).photo).toBe('');
  });
  it('has nothing for guests: that is the hostel app', async () => {
    for (const action of ['get', 'private', 'constructor']) expect((await call({ action, code: 'abcdefghjk' })).status).toBe(400);
  });
});
