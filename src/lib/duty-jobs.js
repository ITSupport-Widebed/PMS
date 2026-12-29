// lib/duty-jobs.js (29 Dec 2026, Khairul): writes the cleanings planned from the duty roster (lib/duty-plan.js).
// They are ordinary cleaningRequests records, so My Cleaning Tasks, the QR scan, Mark done and Points work as before.
// A unit checking out (or with a guest arriving next day) gets the check-out (or make up) job, so Today shows it once.
import { collection, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { assignRequest, BASE_TYPE } from '@/lib/cleaning.js';
import { loadCheckouts, JOBS } from '@/lib/checkouts.js';
import { DUTY_NOTE } from '@/lib/duty-plan.js';

export async function applyDutyJobs(plan, { units, requests, cfg }, me) {
  const who = { updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp() };
  // Which units are checking out, per day. If it can't be read, they are plain cleanings.
  const outs = {};
  const days = [...new Set(plan.create.map(c => c.date))];
  for (let i = 0; i < days.length; i += 5) {
    await Promise.all(days.slice(i, i + 5).map(async d => { outs[d] = await loadCheckouts(d).catch(e => { console.warn('Check-outs:', e); return []; }); }));
  }
  const type = cfg.types.find(t => t.id === BASE_TYPE) || cfg.types[0];
  for (const c of plan.create) {
    const unitCode = String(units.find(u => u.id === c.unitId)?.unitCode || '').slice(0, 60);
    const kind = (outs[c.date] || []).find(x => x.unitId === c.unitId)?.kind || '';
    const fixed = `${kind === 'makeup' ? 'mu' : kind === 'checkout' ? 'co' : 'du'}_${c.date}_${c.unitId}`.replace(/\//g, '-');
    // A cancelled job keeps its id, so a new one needs another
    const ref = requests.some(r => r.id === fixed) ? doc(collection(db, 'cleaningRequests')) : doc(db, 'cleaningRequests', fixed);
    const data = {
      linkId: '', source: 'staff', status: 'pending', propertyId: c.propertyId, propertyName: String(c.propertyName || '').slice(0, 120), unitId: c.unitId, unitCode,
      tenantName: '', date: c.date, slotId: kind || 'duty', slotLabel: kind ? JOBS[kind].label : 'Duty', slotTime: '',
      typeId: type.id, typeLabel: kind ? JOBS[kind].type : type.label, points: Number(type.points) || 0, notes: DUTY_NOTE,
      createdBy: me.user.uid, createdByName: (me.name || '').slice(0, 120), createdAt: serverTimestamp(), ...who
    };
    await setDoc(ref, data);
    await assignRequest({ ...data, id: ref.id }, { uid: c.uid, name: c.name, date: c.date, slotId: data.slotId }, cfg, me);
  }
  for (const a of plan.assign) await assignRequest(a.r, { uid: a.uid, name: a.name, date: a.r.date, slotId: a.r.slotId }, cfg, me);
  // Cancelled quietly: the person is already told their duty changed
  for (const r of plan.cancel) {
    await updateDoc(doc(db, 'cleaningRequests', r.id), { status: 'cancelled', rejectReason: '', closedBy: me.user.uid, closedByName: (me.name || '').slice(0, 120), closedAt: serverTimestamp(), ...who });
  }
}
