import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ db: {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {} }));
vi.mock('firebase/firestore', () => ({
  Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) }, serverTimestamp: () => 'S', deleteField: () => 'D',
  collection: () => ({}), doc: () => ({}), getDoc: async () => ({}), getDocs: async () => ({ docs: [] }), query: () => ({}),
  where: () => ({}), orderBy: () => ({}), limit: () => ({}), writeBatch: () => ({ set() {}, commit: async () => {} }), deleteDoc: async () => {},
  documentId: () => ({}), getCountFromServer: async () => ({}), updateDoc: async () => {}, arrayUnion: () => ({})
}));
const A = await import('../attendance.js');
const E = await import('../attendance-export.js');
const ts = (key, time) => ({ toMillis: () => A.atMy(key, time) });
const D = '2026-12-10';
const rec = extra => ({ id: `a_${D}`, uid: 'a', date: D, name: 'Aina', role: 'operations', clockIn: ts(D, '09:00'), clockOut: ts(D, '18:20'),
  clockInInArea: true, clockInPlace: 'WIDEBED', clockOutInArea: true, clockOutPlace: 'WIDEBED', workedMinutes: 560, ...extra });
const ck = { c1: { at: ts(D, '12:00'), place: 'NOVO', inArea: true }, c2: { at: ts(D, '15:20'), place: 'WIDEBED', inArea: true } };

describe('hours by place', () => {
  it('splits the day by where each piece started and adds up to the worked minutes', () => {
    const r = rec({ checkins: ck, checkinCount: 2 });
    const stops = A.sessionStops(r);
    expect(stops.map(s => [s.label, s.minutes])).toEqual([['WIDEBED', 180], ['NOVO', 200], ['WIDEBED', 180]]);
    expect(A.placeHours(r)).toEqual([{ label: 'WIDEBED', minutes: 360 }, { label: 'NOVO', minutes: 200 }]);
    expect(A.placeHoursText(A.placeHours(r))).toBe('WIDEBED - 6 HOURS\nNOVO - 3 HOURS 20 MINS');
    expect(A.hoursWords(61)).toBe('1 HOUR 1 MIN');
  });
  it('no check-ins: nothing extra', () => { expect(A.placeHours(rec())).toEqual([]); });
  it('off-site check-in: blue, with a map link', () => {
    const r = rec({ checkins: { c1: { at: ts(D, '16:50'), place: 'Jalan Ampang', inArea: false, lat: 3.1, lng: 101.7 } } });
    const s = A.sessionStops(r);
    expect(s[1]).toMatchObject({ label: 'Off-site', detail: 'Jalan Ampang', minutes: 90 });
    expect(s[1].map).toContain('3.1,101.7');
  });
  it('report rows carry places, off-site flag and the person totals', () => {
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const records = [rec({ checkins: ck, checkinCount: 2 }),
      { ...rec(), id: 'a_2026-12-09', date: '2026-12-09', clockIn: ts('2026-12-09', '09:00'), clockOut: ts('2026-12-09', '18:00'), workedMinutes: 540 }];
    const rep = A.dailyReport({ records, staff, holidays: [], cfg: A.DEFAULT_CFG, from: '2026-12-09', to: D, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const p = rep.groups[0].people[0];
    const day = p.rows.find(r => r.key === D);
    expect(day.pairs[0].places.length).toBe(2);
    expect(day.checkins).toBe(2);
    expect(p.totals.places).toEqual([{ label: 'WIDEBED', minutes: 900 }, { label: 'NOVO', minutes: 200 }]);
    expect(p.totals.places.reduce((t, x) => t + x.minutes, 0)).toBe(p.totals.work);
  });
});
describe('Excel', () => {
  it('the payroll Location lists the day step by step; plain days unchanged', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const records = [rec({ checkins: { ...ck, c3: { at: ts(D, '17:00'), place: 'Jalan X', inArea: false } } }),
      { ...rec(), id: 'a_2026-12-09', date: '2026-12-09', clockIn: ts('2026-12-09', '09:00'), clockOut: ts('2026-12-09', '18:00'), workedMinutes: 540 }];
    const rep = A.dailyReport({ records, staff, holidays: [], cfg: A.DEFAULT_CFG, from: '2026-12-09', to: D, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const ws = E.payrollSheet(rep, XLSX, 'now').ws;
    const cells = Object.entries(ws).filter(([k]) => !k.startsWith('!'));
    const multi = cells.find(([, c]) => String(c.v).includes('HOURS'));
    expect(multi[1].v.split('\n')).toEqual(['9am: Clock in: WIDEBED - 3 HOURS', '12pm: Visit in NOVO - 3 HOURS 20 MINS', '3:20pm: Visit in WIDEBED - 1 HOUR 40 MINS',
      '5pm: Visit in OFF-SITE: JALAN X - 1 HOUR 20 MINS', '6:20pm: Clock out: WIDEBED - 9 HOURS 20 MINS']);
    expect(multi[1].s.alignment).toMatchObject({ horizontal: 'left', wrapText: true });
    expect(multi[1].s.fill.fgColor.rgb).toBe('CCFFFF');
    const col = multi[0].replace(/\d+/g, '');
    const plain = cells.filter(([k]) => k.replace(/\d+/g, '') === col).map(([, c]) => c.v);
    expect(plain).toContain('WIDEBED');
  });
});
describe('Excel: off-site places by name', () => {
  const D6 = '2026-12-26';
  const day = extra => ({ id: `a_${D6}`, uid: 'a', date: D6, name: 'Neo', role: 'operations', clockIn: ts(D6, '11:14'), clockOut: ts(D6, '12:11'),
    clockInInArea: false, clockInPlace: 'United Point Mall, Jalan 1/38C, Taman Cuepacs, Segambut, Kepong, Kuala Lumpur, 51200, Malaysia',
    clockOutInArea: false, clockOutPlace: 'Saikong Kitchen, G-23A, United Point Mall', workedMinutes: 57,
    checkins: { c1: { at: ts(D6, '11:32'), place: 'Saikong Kitchen, G-23A, United Point Mall, Segambut', inArea: false },
      c2: { at: ts(D6, '12:09'), place: 'United Point Mall', inArea: false } }, checkinCount: 2, ...extra });
  const report = records => A.dailyReport({ records, staff: [{ uid: 'a', name: 'Neo', role: 'operations' }], holidays: [], cfg: A.DEFAULT_CFG, from: D6, to: D6, today: '2026-12-27', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
  it('names each off-site spot; the page keeps one Off-site total', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const rep = report([day()]);
    const cell = Object.values(E.payrollSheet(rep, XLSX, 'now').ws).find(c => String(c.v).includes('Visit in OFF-SITE:'));
    expect(cell.v.split('\n')).toEqual(['11:14am: Clock in: OFF-SITE: UNITED POINT MALL - 18 MINS', '11:32am: Visit in OFF-SITE: SAIKONG KITCHEN - 37 MINS',
      '12:09pm: Visit in OFF-SITE: UNITED POINT MALL - 2 MINS', '12:11pm: Clock out: OFF-SITE: SAIKONG KITCHEN - 57 MINS']);
    expect(rep.groups[0].people[0].totals.places).toEqual([{ label: 'Off-site', minutes: 57 }]);
  });
  it('short names: unit numbers keep the next part; no address falls back to the coordinates', () => {
    expect(A.placeShort('12, Jalan Ampang, 50450 Kuala Lumpur')).toBe('12, Jalan Ampang');
    const r = day({ clockInPlace: '', clockInLat: 3.2, clockInLng: 101.6 });
    expect(A.placeHours(r, Date.now(), 'sheet').map(p => p.label)).toContain('Off-site: 3.20000, 101.60000');
  });
});
describe('Excel: Location with Visit Out', () => {
  const text = (extra, today = '2026-12-11') => A.dayStepsText(A.dailyReport({ records: [rec(extra)], staff: [], holidays: {}, cfg: A.DEFAULT_CFG, from: D, to: D, today, firstDay: '2026-11-01', deptLabel: x => x })
    .groups[0].people[0].rows[0]).split('\n');
  const visits = { c1: { at: ts(D, '12:00'), place: '183 Ampang', inArea: true, outAt: ts(D, '16:00') }, c2: { at: ts(D, '16:30'), place: 'WIDEBED', inArea: true } };
  it('Crane\'s example: 9am in, 12pm 183 Ampang, 4pm out, 4:30pm WIDEBED, 6pm clock out', () => {
    expect(text({ checkins: visits, clockOut: ts(D, '18:00'), workedMinutes: 540 })).toEqual(['9am: Clock in: WIDEBED - 3 HOURS', '12pm: Visit in 183 AMPANG - 4 HOURS',
      '4pm: Visit out - 30 MINS', '4:30pm: Visit in WIDEBED - 1 HOUR 30 MINS', '6pm: Clock out: WIDEBED - 9 HOURS']);
  });
  it('a forgotten clock-out: no made-up hours', () => {
    expect(text({ checkins: visits, clockOut: undefined, workedMinutes: undefined }).slice(-2)).toEqual(['4:30pm: Visit in WIDEBED', 'No clock-out']);
  });
});
describe('Excel: one Clock In / Clock Out', () => {
  it('folds an old day with 2 clock-ins into one pair, hours per place, no Clock In2 column', async () => {
    const XLSX = (await import('xlsx-js-style')).default;
    const staff = [{ uid: 'a', name: 'Aina', role: 'operations' }];
    const D5 = '2026-12-05';
    const s1 = { id: `a_${D5}`, uid: 'a', date: D5, name: 'Aina', role: 'operations', clockIn: ts(D5, '09:00'), clockOut: ts(D5, '12:30'),
      clockInInArea: true, clockInPlace: 'WIDEBED', clockOutInArea: true, clockOutPlace: 'NOVO', workedMinutes: 210 };
    const s2 = { id: `a_${D5}_s2`, uid: 'a', date: D5, session: 2, name: 'Aina', role: 'operations', clockIn: ts(D5, '14:00'), clockOut: ts(D5, '18:00'),
      clockInInArea: true, clockInPlace: 'NOVO', clockOutInArea: true, clockOutPlace: 'NOVO', workedMinutes: 240 };
    const rep = A.dailyReport({ records: [s1, s2], staff, holidays: [], cfg: A.DEFAULT_CFG, from: D5, to: D5, today: '2026-12-11', firstDay: '2026-11-01', deptLabel: () => 'Ops' });
    const ws = E.payrollSheet(rep, XLSX, 'now').ws;
    const vals = Object.entries(ws).filter(([k]) => !k.startsWith('!')).map(([, c]) => c.v);
    expect(vals).not.toContain('Clock In2');
    expect(vals).toContain('9am: Clock in: WIDEBED - 3 HOURS 30 MINS\n12:30pm: Clock out: NOVO\n2pm: Clock in: NOVO - 4 HOURS\n6pm: Clock out: NOVO - 7 HOURS 30 MINS');
    expect([ws.E7.v, ws.H7.v, ws.K7.v]).toEqual(['09:00', '18:00', 450]);
    expect(ws['!cols'].length).toBe(15);
  });
});
