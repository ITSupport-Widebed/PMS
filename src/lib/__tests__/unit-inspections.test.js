// Unit Inspections (lib/unit-inspections.js, 31 Dec 2026): where a unit is, what is late, and the checks before saving
import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ db: {}, auth: {}, CUSTOM_ROLES: {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {}, friendlyError: e => e.message }));
vi.mock('@/lib/drive.js', () => ({ uploadFile: () => {} }));
import { stateOf, currentOf, rowOf, inFilter, byUrgency, daysLeft, sayDays, sayDate, addDays, defectProblem, dateProblem, tableRows, TABLE_HEAD, today } from '../unit-inspections.js';
import { can, PRESETS } from '../access.js';

const DAY = '2027-01-20', unit = { id: 'u1', unitCode: 'A-1', info: { type: '1BR' } };
const insp = (o = {}) => ({ id: 'i1', unitId: 'u1', status: 'finished', cleared: false, inspectedOn: '2027-01-05', inspectedByName: 'PY', ...o });
const d = (status, o = {}) => ({ inspectionId: 'i1', status, remark: 'Leak', ...o });
const row = (i, defects = []) => rowOf(unit, i ? [i] : [], { i1: defects }, DAY);

describe('the step a unit is on', () => {
  it('none, inspecting, fixes, renovation, done', () => {
    expect(row(null).group).toBe('inspect');
    expect(row(insp({ status: 'inspecting' })).group).toBe('inspect');
    expect(row(insp(), [d('open')]).group).toBe('fix');
    expect(row(insp({ cleared: true })).group).toBe('reno');
    expect(row(insp({ cleared: true, renoStart: '2027-01-06', renoDone: '2027-01-18', renoChecked: '2027-01-19' })).group).toBe('done');
  });
  it('an open defect blocks renovation even when the unit was saved as cleared (two phones)', () => expect(stateOf(insp({ cleared: true }), [d('accepted'), d('open')]).cleared).toBe(false));
  it('all accepted counts as cleared even when that was not saved', () => {
    expect(stateOf(insp(), [d('accepted', { acceptedOn: '2027-01-07' })])).toMatchObject({ cleared: true, clearedOn: '2027-01-07', step: 'reno' });
  });
  it('finished with no defects but not cleared (rare) stays in Fixes, never Renovation', () => expect(stateOf(insp(), []).step).toBe('fix'));
});

describe('which inspection shows', () => {
  const a = insp({ id: 'a', inspectedOn: '2027-01-01' }), b = insp({ id: 'b', inspectedOn: '2027-01-09' });
  it('the newest', () => expect(currentOf([a, b]).id).toBe('b'));
  it('not a cancelled one', () => expect(currentOf([a, { ...b, status: 'cancelled' }]).id).toBe('a'));
  it('an unfinished one first', () => expect(currentOf([{ ...a, status: 'inspecting' }, b]).id).toBe('a'));
  it('all cancelled: not inspected', () => expect(row(insp({ status: 'cancelled' })).status).toBe('Not inspected'));
});

describe('due dates', () => {
  const due = n => row(insp({ fixDue: addDays(DAY, n) }), [d('open')]);
  it('7 days is due soon, 8 is not, today and yesterday are', () => {
    expect([7, 8, 0, -1].map(n => inFilter(due(n), 'soon'))).toEqual([true, false, true, true]);
    expect([7, 0, -1, 1].map(n => due(n).due)).toEqual(['7 days left', 'Due today', '1 day late', '1 day left']);
    expect([0, -1].map(n => due(n).late)).toEqual([false, true]);
  });
  it('nothing is late once it is done', () => {
    expect(row(insp({ cleared: true, fixDue: '2027-01-01', renoStart: '2027-01-06', renoDue: '2027-01-10', renoDone: '2027-01-18' })).soon).toBe(false);
  });
  it('days across a month and a year', () => { expect(daysLeft('2027-02-01', '2026-12-31')).toBe(32); expect(sayDays(null)).toBe(''); });
  it('Malaysia date, not UTC', () => expect(today(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01'));
  it('shows the year only when it is another year', () => { expect(sayDate('2027-01-05', DAY)).toBe('5 Jan'); expect(sayDate('2026-12-31', DAY)).toBe('31 Dec 2026'); });
});

describe('what each line says', () => {
  it('next step', () => {
    expect(row(insp(), [d('open')]).next).toBe('Send defects to developer');
    expect(row(insp({ sentOn: '2027-01-06' }), [d('open'), d('open')]).next).toBe('Waiting for 2 fixes');
    expect(row(insp({ sentOn: '2027-01-06' }), [d('recheck'), d('open')]).next).toBe('Recheck 1 fix');
    expect(row(insp({ cleared: true })).next).toBe('Start renovation');
    expect(row(insp({ cleared: true, renoStart: '2027-01-06', renoDone: '2027-01-19' })).next).toBe('Check renovation');
  });
  it('remark: the first defect and how many more', () => expect(row(insp(), [d('open'), d('open'), d('open')]).remark).toBe('Leak, and 2 more'));
  it('late first, done last', () => {
    const rows = [row(insp({ cleared: true, renoStart: 'x', renoDone: 'x', renoChecked: DAY })), row(null), row(insp({ fixDue: '2027-01-22' }), [d('open')]), row(insp({ fixDue: '2027-01-10' }), [d('open')])];
    expect(byUrgency(rows).map(r => r.kind + (r.late ? '!' : ''))).toEqual(['send!', 'send', 'inspect', 'done']);
  });
  it('Excel has one cell per heading', () => expect(tableRows([row(null)])[0]).toHaveLength(TABLE_HEAD.length));
  it('Excel lists every remark and gives the year', () => {
    const r = tableRows([row(insp({ fixDue: '2027-02-04' }), [d('open', { room: 'Kitchen' }), d('open', { remark: 'Crack', room: 'Living' })])], DAY)[0];
    expect([r[3], r[5], r[6]]).toEqual(['5 Jan 2027', 'Leak (Kitchen)\nCrack (Living)', 'Due 4 Feb 2027']);
  });
});

describe('checks before saving', () => {
  it('defect', () => {
    const ok = { photos: [{}], room: 'Kitchen', remark: 'Leak' };
    expect(defectProblem(ok)).toBe('');
    expect([{ photos: [] }, { room: '' }, { remark: '  ' }, { remark: 'x'.repeat(501) }].every(o => defectProblem({ ...ok, ...o }))).toBe(true);
  });
  it('dates in order', () => {
    expect(dateProblem(insp({ renoStart: '2027-01-08' }), { renoDue: '2027-01-07' })).not.toBe('');
    expect(dateProblem(insp({ renoStart: '2027-01-08' }), { renoDue: '2027-01-31' })).toBe('');
  });
});

describe('who may', () => {
  it('Procurement full, Operations look only, others nothing', () => {
    expect(can({ role: 'procurement' }, 'unitInspection.edit')).toBe(true);
    expect([can({ role: 'operations' }, 'unitInspection.view'), can({ role: 'operations' }, 'unitInspection.edit')]).toEqual([true, false]);
    expect(can({ role: 'marketing' }, 'unitInspection.view')).toBe(false);
    expect(PRESETS.procurement).toContain('unitInspection.view');
  });
});
