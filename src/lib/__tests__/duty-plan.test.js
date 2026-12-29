import { describe, it, expect } from 'vitest';
import { planDutyJobs, DUTY_NOTE } from '../duty-plan.js';

const e = (uid, units) => ({ uid, name: uid, propertyId: 'p', propertyName: 'P', units });
const day = (entries, date = '2026-12-29') => [{ date, entries }];
const job = (unitId, status, assignedUid = '', notes = DUTY_NOTE) => ({ id: unitId, unitId, status, assignedUid, notes, date: '2026-12-29' });

describe('planDutyJobs', () => {
  it('makes one job per ticked unit, shared between the people on it', () => {
    const p = planDutyJobs(day([e('a', ['1', '2']), e('b', ['1', '2'])]), ['a', 'b'], [], '2026-12-29');
    expect(p.create.map(c => [c.unitId, c.uid])).toEqual([['1', 'a'], ['2', 'b']]);
  });
  it('makes none for a whole property or a past day', () => {
    expect(planDutyJobs(day([e('a', [])]), ['a'], [], '2026-12-29').create).toEqual([]);
    expect(planDutyJobs(day([e('a', ['1'])], '2026-12-28'), ['a'], [], '2026-12-29').create).toEqual([]);
  });
  it('gives a waiting job away, and leaves done or already assigned ones', () => {
    const p = planDutyJobs(day([e('a', ['1', '2', '3'])]), ['a'], [job('1', 'pending'), job('2', 'done', 'b'), job('3', 'assigned', 'b', '')], '2026-12-29');
    expect(p.assign.map(x => x.r.id)).toEqual(['1']);
    expect(p.create).toEqual([]);
    expect(p.cancel).toEqual([]);
  });
  it('cancels a roster job when the unit is taken off, but never another job', () => {
    const p = planDutyJobs(day([]), ['a'], [job('1', 'assigned', 'a'), job('2', 'assigned', 'a', 'Tenant called'), job('3', 'done', 'a')], '2026-12-29');
    expect(p.cancel.map(r => r.id)).toEqual(['1']);
  });
});
