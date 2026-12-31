// POST /api/guest   Portfolio > Guest QR (29 Dec 2026): the QR codes and the content of the guest page. Data: src/lib/guest-page.js.
//   Staff only (Authorization: Bearer <Firebase ID token>; canGuestPage, and only their own properties):
//   { action: 'load', propertyId }               -> { page, shared: { media, rev }, contacts: { contacts, rev }, place }   songs, movies and these contacts are
//                                                   for every property; page.contacts = this property's own numbers, which win over them;
//                                                   place = { address, lat, lng, approx, hasPhoto, photo }: from Portfolio > Properties
//   { action: 'photo', propertyId }              -> { photo }   copies the building photo for the guest page (after it was changed there)
//   { action: 'save', propertyId, rev, page }    -> { page }   412 when someone else saved in between
//   { action: 'saveMedia', propertyId, rev, media }   -> { shared }   412 as above. propertyId = a property of theirs: that is what allows them
//   { action: 'saveContacts', propertyId, rev, contacts }   -> { contacts: { contacts, rev } }   the same
//   { action: 'saveShop', propertyId, rev, shop }   -> { shop: { shop, rev } }   { action: 'saveAds', propertyId, rev, ads }   -> { ads: { ads, rev } }   the same; load gives both too
//   { action: 'image', propertyId, data }        -> { id }   keeps a picture (data: address of a JPEG) for the shop or the ads
//   { action: 'codes', propertyId, unitIds, replace }   -> { codes }   a code for each unit without one; replace: a new code, the old one stops
//   { action: 'remove', propertyId, unitIds }    -> { codes }   those units have no code any more; the printed ones stop
// Guests never come here: their page is the separate widebedHostelApp, which only reads guestPages and guestCodes.
// These records are written only here, with the service account: no security rule opens them. Vercel variables: FIREBASE_ADMIN_JSON, FIREBASE_API_KEY.
import { randomBytes } from 'node:crypto';
import { HttpError, caller } from './push.js';
import { store } from './apply.js';
import { buildingPhoto } from './drive.js';
import { canGuestPage, cleanPage, cleanMedia, cleanContacts, contactsProblem, cleanShop, shopProblem, cleanAds, adsProblem, blankPage, newCode, placeOf } from '../src/lib/guest-page.js';

const ID_OK = /^[A-Za-z0-9_-]{1,120}$/;
// The signed-in staff member, allowed on this property
async function staff(req, db, propertyId) {
  const uid = await caller(req);
  if (!ID_OK.test(propertyId || '')) throw new HttpError(400, 'Pick a property.');
  const me = await db.get(`users/${uid}`);
  if (!me || me.active === false || !me.role) throw new HttpError(403, 'Not allowed.');
  // Their own ticks, else their role's list from the Roles page, else the role's preset (as api/property-map.js)
  const perms = Array.isArray(me.perms) ? me.perms : (await db.get(`roles/${encodeURIComponent(me.role)}`))?.perms;
  if (!canGuestPage({ role: me.role, perms: Array.isArray(perms) ? perms : null })) throw new HttpError(403, 'Not allowed.');
  if (me.role !== 'director' && !(Array.isArray(me.properties) && me.properties.includes(propertyId))) throw new HttpError(403, 'This property is not one of yours.');
  return { uid, name: String(me.displayName || '').slice(0, 120) };
}
const forStaff = d => ({ ...cleanPage(d || blankPage()), codes: d?.codes || {}, rev: d?.rev || 0, updatedByName: d?.updatedByName || '', updatedAt: d?.updatedAt || null });

async function load(req, b) {
  const db = await store();
  await staff(req, db, b.propertyId);
  const [page, shared, contacts, shop, ads, property] = await Promise.all([db.get(`guestPages/${b.propertyId}`), db.get(MEDIA_DOC), db.get(CONTACTS_DOC), db.get(SHOP_DOC), db.get(ADS_DOC), db.get(`properties/${b.propertyId}`)]);
  return { page: forStaff(page), shared: forList(shared), contacts: forContacts(contacts), shop: forShop(shop), ads: forAds(ads), place: { ...placeOf(property), hasPhoto: !!property?.photoFileId, photo: await photoOf(db, b.propertyId, property) } };
}

// The building photo as a data: address, '' = none. The hostel app has no Drive, so a small copy is kept in guestPhotos/{propertyId}
// and made again when the property has another photo. Drive not answering never stops the page: the guest then sees the drawn header.
async function photoOf(db, propertyId, property) {
  const fileId = property?.photoFileId || '';
  if (!fileId) return '';
  const path = `guestPhotos/${propertyId}`;
  let p = await db.get(path);
  if (p?.fileId !== fileId) {
    try { p = { fileId, v: Date.now(), ...await buildingPhoto(fileId) }; await db.transaction(async (read, write) => write(path, p)); }
    catch (e) { console.warn('[guest] building photo not copied:', e.message); return ''; }
  }
  return `data:${p.type};base64,${p.data}`;
}
async function photo(req, b) {
  const db = await store();
  await staff(req, db, b.propertyId);
  return { photo: await photoOf(db, b.propertyId, await db.get(`properties/${b.propertyId}`)) };
}

// ---- the same for every property: the songs and movies, the contact numbers, the shop and the ads ----
const MEDIA_DOC = 'guestShared/media', CONTACTS_DOC = 'guestShared/contacts', SHOP_DOC = 'guestShared/shop', ADS_DOC = 'guestShared/ads';
const forList = d => ({ media: cleanMedia(d?.media), rev: d?.rev || 0 });
const forContacts = d => ({ contacts: cleanContacts(d?.contacts), rev: d?.rev || 0 });
const forShop = d => ({ shop: cleanShop(d), rev: d?.rev || 0 }), forAds = d => ({ ads: cleanAds(d), rev: d?.rev || 0 });
const imagesOf = d => [...(d?.items || []), ...(d?.slides || [])].map(x => x.img).filter(Boolean);
async function saveShared(req, b, path, fields, what) {
  const db = await store(), me = await staff(req, db, b.propertyId);
  return db.transaction(async (read, write) => {
    const now = await read(path);
    if ((now?.rev || 0) !== b.rev) throw new HttpError(412, `${now?.updatedByName || 'Someone else'} changed the ${what} while you were editing. Reload to see their changes.`);
    const data = { ...fields, rev: b.rev + 1, updatedBy: me.uid, updatedByName: me.name, updatedAt: new Date() };
    write(path, data, Object.keys(data));
    const used = imagesOf(data);
    for (const id of new Set(imagesOf(now))) if (!used.includes(id)) write(`guestImages/${id}`, { removedAt: data.updatedAt });
    return data;
  });
}
const saveMedia = async (req, b) => ({ shared: forList(await saveShared(req, b, MEDIA_DOC, { media: cleanMedia(b.media) }, 'songs and movies')) });
async function saveContacts(req, b) {
  const contacts = cleanContacts(b.contacts), problem = contactsProblem(contacts);
  if (problem) throw new HttpError(400, problem);
  return { contacts: forContacts(await saveShared(req, b, CONTACTS_DOC, { contacts }, 'contact numbers')) };
}

async function saveShop(req, b) {
  const shop = cleanShop(b.shop), problem = shopProblem(shop);
  if (problem) throw new HttpError(400, problem);
  return { shop: forShop(await saveShared(req, b, SHOP_DOC, shop, 'shop')) };
}
async function saveAds(req, b) {
  const ads = cleanAds(b.ads), problem = adsProblem(ads);
  if (problem) throw new HttpError(400, problem);
  return { ads: forAds(await saveShared(req, b, ADS_DOC, ads, 'ads')) };
}
async function image(req, b) {
  const db = await store(), me = await staff(req, db, b.propertyId), data = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(b.data || '')?.[1];
  if (!data || !Buffer.from(data.slice(0, 8), 'base64').subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) throw new HttpError(400, 'That is not a picture.');
  const id = randomBytes(10).toString('hex');
  await db.transaction(async (read, write) => write(`guestImages/${id}`, { type: 'image/jpeg', data, at: new Date(), by: me.uid }));
  return { id };
}

async function save(req, b) {
  const db = await store(), me = await staff(req, db, b.propertyId), next = cleanPage(b.page), problem = contactsProblem(next.contacts);
  if (problem) throw new HttpError(400, problem);
  if (!b.page?.contacts) delete next.contacts;   // a PMS page opened before 30 Dec 2026 does not send them: keep what is saved
  const page = await db.transaction(async (read, write) => {
    const path = `guestPages/${b.propertyId}`, now = await read(path);
    // 412, not 409: the transaction helper tries a 409 again
    if ((now?.rev || 0) !== b.rev) throw new HttpError(412, `${now?.updatedByName || 'Someone else'} saved this page while you were editing. Reload to see their changes.`);
    const data = { propertyId: b.propertyId, ...next, rev: b.rev + 1, updatedBy: me.uid, updatedByName: me.name, updatedAt: new Date() };
    write(path, data, Object.keys(data));
    return forStaff({ ...now, ...data });
  });
  return { page };
}

async function codes(req, b) {
  const db = await store(), me = await staff(req, db, b.propertyId);
  const ids = [...new Set(Array.isArray(b.unitIds) ? b.unitIds : [])];
  if (!ids.length || ids.length > 200 || !ids.every(id => ID_OK.test(id))) throw new HttpError(400, 'Pick a unit (200 at most at a time).');
  if (b.replace === true && ids.length > 1) throw new HttpError(400, 'Replace one code at a time.');
  const units = await Promise.all(ids.map(id => db.get(`units/${id}`)));
  if (units.some(u => !u || u.propertyId !== b.propertyId || u.active === false)) throw new HttpError(400, 'That unit is not in this property. Refresh and try again.');
  const result = await db.transaction(async (read, write) => {
    const path = `guestPages/${b.propertyId}`, now = await read(path), all = { ...(now?.codes || {}) }, at = new Date();
    for (const unitId of ids) {
      const old = all[unitId];
      if (old && b.replace !== true) continue;
      if (old) write(`guestCodes/${old}`, { active: false, replacedAt: at, replacedBy: me.uid }, ['active', 'replacedAt', 'replacedBy']);
      all[unitId] = newCode();
      write(`guestCodes/${all[unitId]}`, { propertyId: b.propertyId, unitId, active: true, createdAt: at, createdBy: me.uid });
    }
    // A first code also makes the page record, so the code opens before anything is written on it
    if (now) write(path, { codes: all }, ['codes']);
    else write(path, { propertyId: b.propertyId, ...cleanPage(blankPage()), codes: all, rev: 0 });
    return all;
  });
  return { codes: result };
}

// The code record stays, switched off, so the same code is never handed out again
async function remove(req, b) {
  const db = await store(), me = await staff(req, db, b.propertyId);
  const ids = [...new Set(Array.isArray(b.unitIds) ? b.unitIds : [])];
  if (!ids.length || ids.length > 200 || !ids.every(id => ID_OK.test(id))) throw new HttpError(400, 'Pick a unit (200 at most at a time).');
  return { codes: await db.transaction(async (read, write) => {
    const path = `guestPages/${b.propertyId}`, all = { ...((await read(path))?.codes || {}) }, at = new Date();
    const has = ids.filter(id => Object.hasOwn(all, id));   // someone else may have deleted some already
    for (const id of has) {
      write(`guestCodes/${all[id]}`, { active: false, removedAt: at, removedBy: me.uid }, ['active', 'removedAt', 'removedBy']);
      delete all[id];
    }
    if (has.length) write(path, { codes: all }, ['codes']);
    return all;
  }) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 600000) throw new HttpError(413, 'That is too much text.');
    let b; try { b = JSON.parse(raw || '{}') || {}; } catch { throw new HttpError(400, 'Bad request.'); }
    const run = b.action === 'load' ? load : b.action === 'save' ? save : b.action === 'saveMedia' ? saveMedia : b.action === 'saveContacts' ? saveContacts : b.action === 'saveShop' ? saveShop : b.action === 'saveAds' ? saveAds : b.action === 'image' ? image : b.action === 'codes' ? codes : b.action === 'remove' ? remove : b.action === 'photo' ? photo : null;
    if (!run) throw new HttpError(400, 'Unknown action.');
    res.status(200).json(await run(req, b));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' });
    if (!e.status) console.error('[guest]', e);
  }
}
