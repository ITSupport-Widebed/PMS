// Monthly and yearly rent from PMS bookings on Owner Payouts (29 Dec 2026, Khairul): Operations no longer puts these stays
// into eZee, so each lease month is saved as a row in `bookings`, the records Month-end already pays from.
// - A lease month counts in the month it ends. The owner gets that month's rent, nothing else, whether it is paid or not.
// - pmsPay / pmsReceived say what is still unpaid. Accounting's screen only: never on the statement files.
// - The same stay uploaded from eZee is not counted (PMS wins).
// - A row Finance edited, moved or removed by hand keeps that; a completed or sent statement is not touched.
// Every row has fromPms: true, so screens that already read the PMS booking itself can leave it out.
import { collection, deleteField, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit, completedUnitIds } from '@/lib/finance-data.js';
import { allMonthCharges, leaseMonths } from '@/lib/booking-invoice.js';
import { monthRows } from '@/lib/month-pay.js';
import { markDirty } from '@/lib/summary-data.js';
import { stateTag } from '@/lib/states.js';

export const FIRST_MONTH = '2026-12';
const r2 = n => Math.round(n * 100) / 100;
const nightsBetween = (a, d) => Math.round((Date.parse(d) - Date.parse(a)) / 86400000);
const isLease = b => b.longTerm && b.status !== 'cancelled' && b.status !== 'pending' && !!b.unitId;

// The rows the PMS says this check-out month should have: { <document id>: fields }
export function pmsRows(propertyId, month, bookings, payments) {
  const out = {};
  for (const b of bookings.filter(isLease)) {
    const months = leaseMonths(b, b.monthlyRent);
    if (!months.some(x => x.to.slice(0, 7) === month)) continue;
    const pay = monthRows({ long: true, arrival: b.arrival, departure: b.departure, earlyTermination: b.earlyTermination, extraNight: !!b.extraNight, carry: b.carryForward,
      rent: Number(b.monthlyRent) || 0, monthCharges: allMonthCharges(b) }, payments.filter(p => p.bookingId === b.id));
    months.forEach((x, i) => {
      if (x.to.slice(0, 7) !== month || !(x.rent > 0)) return;
      // The agent commission comes off what was received first; the rest goes to the rent
      const commission = (pay[i]?.charges || []).filter(c => c.x.key === 'agentCommission').reduce((s, c) => s + (Number(c.x.amount) || 0), 0);
      const received = r2(Math.min(x.rent, Math.max(0, (pay[i]?.paid || 0) + (pay[i]?.carryIn || 0) - commission)));
      out[`PMS-${b.id}-${x.from}`] = {
        fromPms: true, pmsBookingId: b.id, propertyId, reservationNo: String(b.bookingNo || b.id), unitId: b.unitId, unitCode: b.unitCode || '',
        source: b.bookingSource || 'PMS', otaKey: 'direct', rateType: b.rentType === 'Yearly' ? 'Yearly' : 'Monthly',
        arrival: x.from, departure: x.to, departureMonth: month, nights: nightsBetween(x.from, x.to), allRoomCharges: x.rent, totalInclTax: x.rent, sst: 0,
        pmsPay: received >= x.rent - 0.005 ? '' : received > 0 ? 'part' : 'unpaid', pmsReceived: received
      };
    });
  }
  return out;
}

// Is this eZee row the same stay as one of the PMS rows? By the eZee number on the booking, else a long stay in the same
// unit over the same dates (a short stay that only overlaps stays counted: it is someone else's money)
export function samePmsStay(e, rows, bookings) {
  return Object.values(rows).some(r => {
    const b = bookings.find(x => x.id === r.pmsBookingId);
    const no = String(b?.ezeeReservationNo || '').trim();
    if (no && no === String(e.reservationNo)) return true;
    return e.unitId === r.unitId && Number(e.nights) >= 28 && e.arrival < b.departure && e.departure > b.arrival;
  });
}

// What has to be written: existing = this month's saved rows { id: data }, done = units whose statement can't change
export function planPmsRent({ wanted, existing, bookings, done }) {
  const writes = [], count = { added: 0, updated: 0, removed: 0, replaced: 0 };
  const locked = (...units) => units.some(u => u && done.has(u));
  const counted = {};   // rows that really count: not removed by hand
  for (const [id, row] of Object.entries(wanted)) {
    const old = existing[id];
    if (old?.removedByHand) continue;
    counted[id] = old?.movedByHand ? { ...row, unitId: old.unitId } : row;
    if (locked(row.unitId, old?.unitId)) continue;
    const data = { ...row };
    if (old?.movedByHand) { delete data.unitId; delete data.unitCode; }
    const back = !old || old.pmsGone;
    if (!back && Object.entries(data).every(([k, v]) => old[k] === v)) continue;
    writes.push({ id, data: { ...data, status: 'active' }, clear: old?.pmsGone ? ['pmsGone'] : [], units: [old?.unitId, old?.movedByHand ? null : row.unitId], isNew: !old });
    count[back ? 'added' : 'updated']++;
  }
  for (const [id, old] of Object.entries(existing)) {
    if (locked(old.unitId) || old.removedByHand || old.supersededBy) continue;
    if (old.fromPms) {
      if (wanted[id] || old.status === 'cancelled') continue;
      writes.push({ id, data: { status: 'cancelled', pmsGone: true }, clear: [], units: [old.unitId] });
      count.removed++;
      continue;
    }
    const same = samePmsStay(old, counted, bookings);
    if (same && old.status !== 'cancelled') {
      writes.push({ id, data: { status: 'cancelled', pmsReplaced: true, pmsReplacedHash: old.rawHash || null }, clear: [], units: [old.unitId] });
      count.replaced++;
    } else if (!same && old.pmsReplaced && old.status === 'cancelled' && (old.rawHash || null) === old.pmsReplacedHash) {
      // the PMS stay is gone, and eZee has not changed the row since: it counts again
      writes.push({ id, data: { status: 'active' }, clear: ['pmsReplaced', 'pmsReplacedHash'], units: [old.unitId] });
      count.added++;
    }
  }
  return { writes, count };
}

// Brings one property's month up to date. Returns the counts, or null when there was nothing to change.
export async function syncPmsRent(propertyId, month, me) {
  if (!propertyId || month < FIRST_MONTH) return null;
  const rowsOf = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
  const of = name => query(collection(db, name), where('propertyId', '==', propertyId));
  const [off, saved, done] = await Promise.all([
    getDocs(of('offlineBookings')).then(rowsOf),
    getDocs(query(of('bookings'), where('departureMonth', '==', month))).then(rowsOf),
    completedUnitIds(propertyId, month)
  ]);
  const ids = off.filter(b => isLease(b) && leaseMonths(b, b.monthlyRent).some(x => x.to.slice(0, 7) === month)).map(b => b.id);
  const payments = [];
  for (let i = 0; i < ids.length; i += 30) payments.push(...rowsOf(await getDocs(query(of('offlinePayments'), where('bookingId', 'in', ids.slice(i, i + 30))))));
  const wanted = pmsRows(propertyId, month, off, payments);
  const existing = Object.fromEntries(saved.map(b => [b.id, b]));
  // A row saved under another month (the lease dates changed): it moves, unless that month's statement is completed
  const elsewhere = {}, held = new Set();
  for (const id of Object.keys(wanted).filter(k => !existing[k])) {
    const s = await getDoc(doc(db, 'bookings', id));
    if (!s.exists()) continue;
    const o = s.data();
    if (o.removedByHand || (await completedUnitIds(propertyId, o.departureMonth)).has(o.unitId)) held.add(id);
    else elsewhere[id] = o;
  }
  held.forEach(id => delete wanted[id]);
  const { writes, count } = planPmsRent({ wanted, existing, bookings: off, done });
  if (!writes.length) return null;
  for (let i = 0; i < writes.length; i += 150) {
    const batch = writeBatch(db), units = [];
    for (const w of writes.slice(i, i + 150)) {
      const moved = elsewhere[w.id];
      batch.set(doc(db, 'bookings', w.id), { ...w.data, ...Object.fromEntries(w.clear.map(k => [k, deleteField()])),
        ...(w.isNew && !moved ? { firstImportedAt: serverTimestamp() } : {}), lastImportedAt: serverTimestamp(), ...stateTag(propertyId) }, { merge: true });
      units.push(...w.units.filter(Boolean));
      if (moved) markDirty(batch, propertyId, moved.departureMonth, [moved.unitId]);
    }
    markDirty(batch, propertyId, month, units);
    if (!i) audit(batch, me, { action: 'pms.rent', entity: `properties/${propertyId}`, propertyId, month,
      changes: Object.entries(count).filter(([, n]) => n).map(([field, n]) => ({ field, old: null, new: n })), reason: 'Rent from PMS bookings' });
    await batch.commit();
  }
  return count;
}
