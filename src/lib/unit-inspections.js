// Unit Inspections (31 Dec 2026). Procurement inspects a unit on site: photo and remark per defect, recheck of each fix,
// then the renovation dates. Pages: Procurement/UnitInspections. Firestore rules: "Unit Inspections".
//   unitInspections/{id}        one inspection of one unit; .../log/{id} its history
//   unitDefects/{id}            one defect: open -> recheck (after photo taken) -> accepted, or sent back to open
//   unitInspectionPhotos/{id}   one photo, kept here so it works with no connection; moved to Drive when the unit is done
// Saves are never awaited by the pages: with no connection Firestore keeps them on the phone and sends them later.
import { collection, doc, query, where, writeBatch, updateDoc, serverTimestamp } from 'firebase/firestore';
import { reactive } from 'vue';
import { db } from '@/lib/firebase.js';
import { can, dirLike } from '@/lib/access.js';
import { canSee } from '@/lib/property-scope.js';
import { audit, friendlyError } from '@/lib/finance-data.js';
import { uploadFile } from '@/lib/drive.js';
import { toast } from '@/lib/toast.js';

export const UI_PATH = '/Procurement/unit-inspections';
export const ROOMS = ['Kitchen', 'Living', 'Bedroom 1', 'Bedroom 2', 'Bathroom 1', 'Bathroom 2', 'Balcony', 'Other'];
export const WORDS = ['Leak', 'Crack', 'Stain', 'Loose', 'Not working', 'Missing'];
export const FIX_DAYS = 30, SOON_DAYS = 7, MAX_PHOTOS = 4;
export const FILTERS = [['all', 'All'], ['soon', 'Late or due soon'], ['inspect', 'Inspect'], ['fix', 'Fixes'], ['reno', 'Renovation'], ['done', 'Done']];
export const DEFECT = { open: ['Open', 'red'], recheck: ['To recheck', 'amber'], accepted: ['Accepted', 'green'] };

export const canInspect = (me, propertyId) => can(me, 'unitInspection.edit') && canSee(propertyId, me);
export const canCancel = me => dirLike(me);

// ---------- Dates ('YYYY-MM-DD', Malaysia time) ----------
const DAY = 86400e3, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const today = (now = new Date()) => new Date(now.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const daysLeft = (due, day = today()) => (due ? Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / DAY) : null);
export const sayDays = n => (n == null ? '' : n === 0 ? 'Due today' : n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} late` : `${n} ${n === 1 ? 'day' : 'days'} left`);
// "5 Jan", with the year only when it isn't this year
export const sayDate = (d, day = today()) => (d ? `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}${d.slice(0, 4) === day.slice(0, 4) ? '' : ' ' + d.slice(0, 4)}` : '');
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---------- Where a unit is ----------
const ms = t => (t?.toMillis ? t.toMillis() : 0);
const newestFirst = (a, b) => (b.inspectedOn || '').localeCompare(a.inspectedOn || '') || ms(b.createdAt) - ms(a.createdAt);
// Not cancelled, newest first
export const liveInspections = list => list.filter(i => i.status !== 'cancelled').sort(newestFirst);
// One not finished yet wins, so a second phone's inspection is never hidden behind a newer finished one
export const currentOf = list => { const l = liveInspections(list); return l.find(i => i.status === 'inspecting') || l[0] || null; };

// The defects decide, not only the saved `cleared`: two phones offline can leave it out of date.
export function stateOf(insp, defects = []) {
  const n = { total: defects.length, open: 0, recheck: 0, accepted: 0 };
  for (const d of defects) if (d.status in n) n[d.status]++;
  const left = n.open + n.recheck, finished = insp?.status === 'finished';
  const cleared = finished && left === 0 && (n.total > 0 || insp.cleared === true);
  const clearedOn = !cleared ? null : insp.clearedOn || defects.map(d => d.acceptedOn || '').sort().pop() || null;
  const step = !finished ? 'inspect' : !cleared ? 'fix' : insp.renoChecked ? 'done' : 'reno';
  return { ...n, left, cleared, clearedOn, step };
}

const RANK = { inspecting: 1, recheck: 2, check: 3, start: 4, send: 5, waiting: 6, reno: 7, inspect: 8, done: 9 };
// One line of the table / list for a unit
export function rowOf(unit, inspections = [], defectsBy = {}, day = today()) {
  const i = currentOf(inspections), defects = i ? defectsBy[i.id] || [] : [], s = stateOf(i, defects);
  const base = { id: unit.id, unit: unit.unitCode, type: unit.info?.type || i?.unitType || '', inspection: i, group: s.step, defects: s.total,
    date: sayDate(i?.inspectedOn, day), by: i?.inspectedByName || '', remark: '', done: '', start: '', comp: '', chk: '', note: i?.renoComment || '', days: null, daysOn: '' };
  if (!i) return finish({ ...base, status: 'Not inspected', tone: 'grey', next: 'Inspect', kind: 'inspect' });
  const inOrder = [...defects].sort((a, b) => ms(a.createdAt) - ms(b.createdAt)), first = inOrder[0];
  base.remarks = inOrder.map(d => `${d.remark} (${d.room})`).join('\n');   // all of them, for Excel
  if (first) base.remark = first.remark + (s.total > 1 ? `, and ${s.total - 1} more` : '');
  base.status = s.recheck ? `${s.recheck} to recheck` : s.open ? `${s.open} open` : s.total ? `${s.total} of ${s.total} fixed` : i.status === 'inspecting' ? 'Inspecting' : 'No defects';
  base.tone = s.recheck ? 'amber' : s.open ? 'red' : i.status === 'inspecting' ? 'grey' : 'green';
  if (s.step === 'inspect') return finish({ ...base, start: s.total ? 'On hold' : '', next: 'Continue inspection', kind: 'inspecting' });
  if (s.step === 'fix') {
    const kind = s.recheck ? 'recheck' : i.sentOn ? 'waiting' : 'send';
    return finish({ ...base, start: 'On hold', done: i.fixDue ? `Due ${sayDate(i.fixDue, day)}` : '', days: daysLeft(i.fixDue, day), daysOn: 'fix', kind,
      next: kind === 'recheck' ? `Recheck ${plural(s.recheck, 'fix', 'fixes')}` : kind === 'waiting' ? `Waiting for ${plural(s.open, 'fix', 'fixes')}` : 'Send defects to developer' });
  }
  if (s.total) base.done = sayDate(s.clearedOn, day);
  base.start = i.renoStart ? sayDate(i.renoStart, day) : 'Ready';
  base.comp = i.renoDone ? sayDate(i.renoDone, day) : i.renoDue ? `Due ${sayDate(i.renoDue, day)}` : '';
  base.chk = sayDate(i.renoChecked, day);
  if (s.step === 'done') return finish({ ...base, next: 'Done', kind: 'done' });
  if (i.renoDone) return finish({ ...base, next: 'Check renovation', kind: 'check' });
  if (!i.renoStart) return finish({ ...base, next: 'Start renovation', kind: 'start' });
  return finish({ ...base, next: `Renovating since ${sayDate(i.renoStart, day)}`, kind: 'reno', days: daysLeft(i.renoDue, day), daysOn: 'reno' });
}
const finish = r => ({ ...r, due: sayDays(r.days), soon: r.days != null && r.days <= SOON_DAYS, late: r.days != null && r.days < 0, rank: RANK[r.kind] });

export const inFilter = (row, id) => id === 'all' || (id === 'soon' ? row.soon : row.group === id);
// Late first, then due soon, then whatever waits on us; same place: the order the units came in
export const byUrgency = rows => rows.map((r, i) => [r, i]).sort(([a, x], [b, y]) =>
  (b.soon - a.soon) || (a.soon ? a.days - b.days : 0) || a.rank - b.rank || x - y).map(([r]) => r);

export const byInspection = defects => { const m = {}; for (const d of defects) (m[d.inspectionId] = m[d.inspectionId] || []).push(d); return m; };

// Checks before saving. '' = fine. Same limits as the rules, because a refused save disappears again once it syncs.
export function defectProblem({ photos, room, remark }) {
  if (!photos?.length) return 'Take a photo first.';
  if (!room) return 'Choose the room.';
  if (!String(remark || '').trim()) return 'Write what is wrong.';
  return String(remark).trim().length > 500 ? 'Keep the remark under 500 letters.' : '';
}
export function dateProblem(insp, change) {
  const d = { ...insp, ...change };
  if (d.fixDue && d.fixDue < d.inspectedOn) return 'The fix date is before the inspection.';
  if (d.renoDue && d.renoStart && d.renoDue < d.renoStart) return 'The expected date is before the start.';
  if (d.renoDone && d.renoStart && d.renoDone < d.renoStart) return 'The completed date is before the start.';
  return '';
}

// ---------- Reading ----------
const col = name => collection(db, name);
const at = propertyId => where('propertyId', '==', propertyId);   // the rules refuse any list without it
export const inspectionsQuery = pid => query(col('unitInspections'), at(pid));
export const defectsQuery = pid => query(col('unitDefects'), at(pid));
export const unitInspectionsQuery = (pid, unitId) => query(col('unitInspections'), at(pid), where('unitId', '==', unitId));
export const inspectionDefectsQuery = (pid, id) => query(col('unitDefects'), at(pid), where('inspectionId', '==', id));
export const photosQuery = (pid, id) => query(col('unitInspectionPhotos'), at(pid), where('inspectionId', '==', id));
export const logQuery = (pid, id) => query(collection(db, 'unitInspections', id, 'log'), at(pid));

// ---------- Saving ----------
// Photos saved since the page was opened that the server hasn't confirmed yet
export const uploads = reactive({ photos: {} });
const actor = me => ({ uid: me.user.uid, name: (me.name || '').slice(0, 120) });
const touched = me => { const a = actor(me); return { updatedBy: a.uid, updatedByName: a.name, updatedAt: serverTimestamp() }; };
const refOf = id => doc(db, 'unitInspections', id);

function note(batch, me, insp, action, text) {
  const a = actor(me);
  batch.set(doc(collection(db, 'unitInspections', insp.id, 'log')), { propertyId: insp.propertyId, action, text: text.slice(0, 300), by: a.uid, byName: a.name, at: serverTimestamp() });
}
function send(batch, what, photoIds = []) {
  for (const id of photoIds) uploads.photos[id] = true;
  const done = batch.commit();
  done.catch(e => toast.error(`${what} was not saved. ${friendlyError(e, 'save it')}`)).finally(() => { for (const id of photoIds) delete uploads.photos[id]; });
  return done;
}
function addPhotos(batch, me, insp, defectId, kind, photos) {
  const day = today();
  return photos.map(p => {
    const ref = doc(col('unitInspectionPhotos'));
    batch.set(ref, { inspectionId: insp.id, propertyId: insp.propertyId, defectId, kind, data: p.data, w: p.w, h: p.h, size: p.size, takenAt: `${day} ${p.takenAt || ''}`.trim(), by: me.user.uid, at: serverTimestamp() });
    return ref.id;
  });
}
// A new inspection, added to the batch. Dates not known yet are null: the rules want every field there.
function begin(batch, me, unit, property, more = {}) {
  const a = actor(me), ref = doc(col('unitInspections'));
  const data = { propertyId: property.id, propertyName: property.name || '', unitId: unit.id, unitCode: unit.unitCode || '', unitType: unit.info?.type || '',
    status: 'inspecting', cleared: false, clearedOn: null, inspectedOn: today(), inspectedBy: a.uid, inspectedByName: a.name, fixDue: null, sentOn: null,
    renoStart: null, renoDue: null, renoDone: null, renoChecked: null, renoCheckedBy: null, renoCheckedByName: null, renoComment: null, cancelReason: null,
    createdBy: a.uid, createdByName: a.name, createdAt: serverTimestamp(), ...touched(me), ...more };
  batch.set(ref, data);
  return { ...data, id: ref.id };
}
const change = (batch, me, insp, fields) => batch.update(refOf(insp.id), { ...fields, ...touched(me) });

// insp = null starts the inspection in the same save
export function saveDefect(me, { insp, unit, property, room, remark, photos }) {
  const batch = writeBatch(db), a = actor(me), text = remark.trim();
  const i = insp || begin(batch, me, unit, property);
  const ref = doc(col('unitDefects'));
  batch.set(ref, { inspectionId: i.id, propertyId: i.propertyId, unitId: i.unitId, room, remark: text, status: 'open', foundOn: today(), fixedOn: null, acceptedOn: null,
    recheckRemark: null, sentBack: 0, createdBy: a.uid, createdByName: a.name, createdAt: serverTimestamp(), ...touched(me) });
  if (insp) change(batch, me, i, { cleared: false, clearedOn: null });   // always: another phone may have cleared the unit meanwhile
  const ids = addPhotos(batch, me, i, ref.id, 'before', photos);
  note(batch, me, i, 'defect', `Defect added: ${text}, ${room}`);
  return { id: i.id, saved: send(batch, 'The defect', ids) };
}
export function editDefect(me, insp, defect, { room, remark }) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'unitDefects', defect.id), { room, remark: remark.trim(), ...touched(me) });
  note(batch, me, insp, 'defect.edit', `Defect changed: "${defect.remark.slice(0, 110)}" to "${remark.trim().slice(0, 110)}", ${room}`);
  return send(batch, 'The change');
}
export function noDefects(me, { insp, unit, property }) {
  // The rules start every inspection as "inspecting", so a new one is saved first, then finished (saves keep their order offline)
  let i = insp;
  if (!i) { const first = writeBatch(db); i = begin(first, me, unit, property); send(first, 'The inspection'); }
  const batch = writeBatch(db);
  change(batch, me, i, { status: 'finished', cleared: true, clearedOn: today() });
  note(batch, me, i, 'finish', 'Inspection finished, no defects');
  audit(batch, me, { action: 'unitInspection.finish', entity: `unitInspections/${i.id}`, propertyId: i.propertyId, reason: `${i.unitCode}: no defects` });
  return { id: i.id, saved: send(batch, 'The inspection') };
}
export function finishInspection(me, insp, count, fixDue) {
  const batch = writeBatch(db);
  change(batch, me, insp, { status: 'finished', cleared: false, clearedOn: null, fixDue });
  note(batch, me, insp, 'finish', `Inspection finished, ${plural(count, 'defect')}. Fix by ${sayDate(fixDue)}`);
  audit(batch, me, { action: 'unitInspection.finish', entity: `unitInspections/${insp.id}`, propertyId: insp.propertyId, reason: `${insp.unitCode}: ${plural(count, 'defect')}` });
  return send(batch, 'The inspection');
}
export function reopenInspection(me, insp) {
  const batch = writeBatch(db);
  change(batch, me, insp, { status: 'inspecting', cleared: false, clearedOn: null, fixDue: null, sentOn: null });
  note(batch, me, insp, 'reopen', 'Inspection opened again');
  return send(batch, 'The change');
}
export function markSent(me, insp) {
  const batch = writeBatch(db);
  change(batch, me, insp, { sentOn: today() });
  note(batch, me, insp, 'sent', 'Defects sent to developer');
  return send(batch, 'The change');
}
export function addAfterPhoto(me, insp, defect, photo) {
  const batch = writeBatch(db);
  const ids = addPhotos(batch, me, insp, defect.id, 'after', [photo]);
  if (defect.status === 'open') {
    batch.update(doc(db, 'unitDefects', defect.id), { status: 'recheck', fixedOn: today(), ...touched(me) });
    note(batch, me, insp, 'recheck', `Ready to recheck: ${defect.remark}`);
  }
  return send(batch, 'The photo', ids);
}
// left = defects still not accepted, this one included
export function acceptFix(me, insp, defect, left) {
  const batch = writeBatch(db), last = left <= 1;
  batch.update(doc(db, 'unitDefects', defect.id), { status: 'accepted', acceptedOn: today(), ...touched(me) });
  if (last) change(batch, me, insp, { cleared: true, clearedOn: today() });
  note(batch, me, insp, 'accept', `Fix accepted: ${defect.remark}`);
  audit(batch, me, { action: 'unitInspection.accept', entity: `unitDefects/${defect.id}`, propertyId: insp.propertyId, reason: `${insp.unitCode}: ${defect.remark}`.slice(0, 300) });
  return send(batch, 'The accepted fix');
}
export function sendBack(me, insp, defect, why) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'unitDefects', defect.id), { status: 'open', fixedOn: null, recheckRemark: why.trim(), sentBack: (defect.sentBack || 0) + 1, ...touched(me) });
  note(batch, me, insp, 'back', `Sent back: ${defect.remark}. ${why.trim()}`);
  audit(batch, me, { action: 'unitInspection.sendBack', entity: `unitDefects/${defect.id}`, propertyId: insp.propertyId, reason: `${insp.unitCode}: ${why.trim()}`.slice(0, 300) });
  return send(batch, 'The sent back fix');
}
// Dates: renoStart, renoDue, renoDone, fixDue. st = stateOf(): starting also puts a wrong `cleared` right.
const DATE_LABEL = { fixDue: 'Fix by', renoStart: 'Renovation started', renoDue: 'Expected completion', renoDone: 'Renovation completed' };
export function setDates(me, insp, st, fields) {
  const batch = writeBatch(db), keys = Object.keys(fields).filter(k => (fields[k] || null) !== (insp[k] || null));
  if (!keys.length) return Promise.resolve();
  const put = Object.fromEntries(keys.map(k => [k, fields[k] || null]));
  if (put.renoStart && st.cleared) Object.assign(put, { cleared: true, clearedOn: st.clearedOn || today() });
  change(batch, me, insp, put);
  note(batch, me, insp, 'dates', keys.map(k => `${DATE_LABEL[k]}: ${put[k] ? sayDate(put[k]) : 'removed'}`).join(', '));
  audit(batch, me, { action: 'unitInspection.dates', entity: `unitInspections/${insp.id}`, propertyId: insp.propertyId, changes: keys.map(k => ({ field: k, from: insp[k] || null, to: put[k] })), reason: insp.unitCode });
  return send(batch, 'The dates');
}
export function checkRenovation(me, insp, photos, comment) {
  const batch = writeBatch(db), a = actor(me);
  const ids = addPhotos(batch, me, insp, null, 'renovation', photos);
  change(batch, me, insp, { renoChecked: today(), renoCheckedBy: a.uid, renoCheckedByName: a.name, renoComment: comment.trim() || null });
  note(batch, me, insp, 'checked', 'Renovation checked');
  audit(batch, me, { action: 'unitInspection.renoChecked', entity: `unitInspections/${insp.id}`, propertyId: insp.propertyId, reason: insp.unitCode });
  return send(batch, 'The check', ids);
}
export function uncheckRenovation(me, insp) {
  const batch = writeBatch(db);
  change(batch, me, insp, { renoChecked: null, renoCheckedBy: null, renoCheckedByName: null });
  note(batch, me, insp, 'unchecked', 'Renovation check undone');
  return send(batch, 'The change');
}
export function cancelInspection(me, insp, reason) {
  const batch = writeBatch(db);
  change(batch, me, insp, { status: 'cancelled', cancelReason: reason.trim().slice(0, 500) });
  note(batch, me, insp, 'cancel', `Inspection cancelled: ${reason.trim()}`);
  audit(batch, me, { action: 'unitInspection.cancel', entity: `unitInspections/${insp.id}`, propertyId: insp.propertyId, reason: `${insp.unitCode}: ${reason.trim()}`.slice(0, 300) });
  return send(batch, 'The cancellation');
}

// ---------- Google Drive ----------
// A finished unit's photos move to Drive and leave Firestore (1 GiB free, about 400 KB a photo). Only then: until the unit
// is done, the photos must open on site with no connection. Quiet: a photo that fails stays here and is tried next time.
export const DRIVE_KIND = 'unit-inspections';
let moving = false;
export async function movePhotosToDrive(insp, photos) {
  if (moving || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
  moving = true;
  let n = 0;
  try {
    for (const p of photos) {
      if (!p.data || p.driveId || uploads.photos[p.id]) continue;
      const blob = await (await fetch(p.data)).blob();
      const up = await uploadFile(DRIVE_KIND, insp.id, new File([blob], `${insp.unitCode} ${p.kind} ${p.id.slice(0, 6)}.jpg`.replace(/[\\/:*?"<>|]/g, '-'), { type: 'image/jpeg' }), undefined, `${insp.propertyName} ${insp.unitCode}`);
      if (!up.file?.id) throw new Error('Drive gave no file id.');
      await updateDoc(doc(db, 'unitInspectionPhotos', p.id), { data: null, driveId: up.file.id, driveUrl: up.file.webViewLink || '' });
      n++;
    }
  } catch (e) { console.warn('Photos stay in the PMS for now:', e.message); }
  moving = false;
  return n;
}

// ---------- Excel ----------
export const TABLE_HEAD = ['No', 'Unit', 'Type', 'Date inspection', 'Defect status', 'Remarks', 'Defects completion date', 'Inspected by', 'Renovation start', 'Renovation completed', 'Renovation checked', 'Completion comment'];
// The screen leaves out this year and shortens the remarks; a file is read later, so it gets both in full
export const tableRows = (rows, day = today()) => {
  const full = t => String(t || '').replace(/^((?:Due )?\d{1,2} [A-Z][a-z]{2})$/, `$1 ${day.slice(0, 4)}`);
  return rows.map((r, i) => [i + 1, r.unit, r.type, full(r.date), r.status, r.remarks || '', full(r.done), r.by, full(r.start), full(r.comp), full(r.chk), r.note]);
};
