// lib/duty-plan.js (29 Dec 2026, Khairul): which cleanings a saved duty roster should give out. No database here.
// A unit ticked on a duty = one cleaning for that unit that day, given to someone on duty for it. A duty on a whole
// property (no units ticked) gives none. Past days are left alone.
export const DUTY_NOTE = 'From the duty roster.';
const live = r => ['pending', 'assigned', 'done'].includes(r.status);

// days = [{ date, entries }] as just saved; uids = the people whose duty was saved; requests = cleaning jobs known now.
// -> { create: [{ date, unitId, propertyId, propertyName, uid, name }], assign: [{ r, uid, name }], cancel: [r] }
export function planDutyJobs(days, uids, requests, today) {
  const mine = new Set(uids), create = [], assign = [], cancel = [];
  for (const { date, entries } of days) {
    if (date < today) continue;
    const covers = new Map();   // unitId -> the duty entries that have it ticked
    for (const e of entries) for (const id of e.units || []) covers.set(id, [...(covers.get(id) || []), e]);
    const jobs = requests.filter(r => r.date === date && live(r));
    const load = {};
    for (const r of jobs) if (r.assignedUid && r.status !== 'pending') load[r.assignedUid] = (load[r.assignedUid] || 0) + 1;
    // Units shared by several people go to whoever has the fewest that day
    const pick = list => {
      const e = [...list].sort((a, b) => (load[a.uid] || 0) - (load[b.uid] || 0))[0];
      load[e.uid] = (load[e.uid] || 0) + 1;
      return e;
    };
    // Jobs the roster made whose holder no longer has the unit: to someone who does, else cancelled
    for (const r of jobs) {
      if (r.status !== 'assigned' || r.notes !== DUTY_NOTE || !mine.has(r.assignedUid)) continue;
      const list = covers.get(r.unitId) || [];
      if (list.some(e => e.uid === r.assignedUid)) continue;
      load[r.assignedUid]--;
      if (list.length) { const e = pick(list); assign.push({ r, uid: e.uid, name: e.name }); }
      else cancel.push(r);
    }
    for (const [unitId, list] of covers) {
      if (!list.some(e => mine.has(e.uid))) continue;
      const here = jobs.filter(r => r.unitId === unitId);
      const waiting = here.find(r => r.status === 'pending');
      if (waiting) { const e = pick(list); assign.push({ r: waiting, uid: e.uid, name: e.name }); }
      else if (!here.length) {
        const e = pick(list);
        create.push({ date, unitId, propertyId: e.propertyId, propertyName: e.propertyName, uid: e.uid, name: e.name });
      }
    }
  }
  return { create, assign, cancel };
}
