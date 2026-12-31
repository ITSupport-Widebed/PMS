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
const XLSX = (await import('xlsx-js-style')).default;

const ts = (key, time) => ({ toMillis: () => A.atMy(key, time) });
const MON = '2026-12-07', TUE = '2026-12-08', WED = '2026-12-09', THU = '2026-12-10', SAT = '2026-12-12';
const rec = (uid, key, inT, outT, extra = {}) => ({ id: `${uid}_${key}`, uid, date: key, name: uid === 'a' ? 'Aina' : 'Ben', role: 'operations', status: 'present', late: false,
  clockIn: ts(key, inT), ...(outT ? { clockOut: ts(key, outT) } : {}), clockInInArea: true, clockInPlace: 'WIDEBED', clockOutInArea: true, clockOutPlace: 'WIDEBED', ...extra });
const visits = {
  c1: { at: ts(TUE, '11:00'), place: 'Saikong Kitchen, G-23A, United Point Mall', inArea: false, lat: 3.2, lng: 101.6, note: 'Delivering linen', outAt: ts(TUE, '12:30'), outLat: 3.2, outLng: 101.6 },
  c2: { at: ts(TUE, '13:00'), place: 'NOVO', inArea: true },
  c3: { at: ts(TUE, '15:00'), place: 'WIDEBED', inArea: true }
};
const records = [
  rec('a', MON, '09:20', '18:30', { late: true, status: 'late', lateReason: 'Traffic' }),
  rec('a', TUE, '09:00', '18:00', { checkins: visits, checkinCount: 3 }),
  rec('a', WED, '09:00', null, { checkins: { c1: { at: ts(WED, '10:00'), place: 'NOVO', inArea: true } }, checkinCount: 1 }),
  rec('b', MON, '09:00', '15:00', { editNote: 'Forgot to clock out', editedByName: 'Hana' })
];
const report = A.dailyReport({ records, staff: [{ uid: 'a', name: 'Aina', role: 'operations' }, { uid: 'b', name: 'Ben', role: 'operations' }], holidays: { [THU]: { name: 'Test Day' } },
  cfg: A.DEFAULT_CFG, from: MON, to: SAT, today: '2026-12-14', firstDay: '2026-11-01', deptLabel: () => 'Operations' });
const col = (rows, i) => rows.map(r => r[i]);

describe('Visit Out', () => {
  it('stops the hours at that place; the gap is Between visits and the day still adds up', () => {
    const r = records[1];
    expect(A.sessionStops(r).map(s => [A.stopWord(s), s.label, s.minutes])).toEqual([['Clock in', 'WIDEBED', 120], ['Visit in', 'Off-site', 90],
      ['Visit out', 'Between visits', 30], ['Visit in', 'NOVO', 120], ['Visit in', 'WIDEBED', 180]]);
    expect(A.placeHours(r).reduce((t, p) => t + p.minutes, 0)).toBe(540);
  });
  it('adds no empty Between visits line when they clock out in the same minute', () => {
    const r = rec('a', TUE, '09:00', '12:00', { checkins: { c1: { at: ts(TUE, '10:00'), place: 'NOVO', inArea: true, outAt: ts(TUE, '12:00') } } });
    expect(A.placeHours(r).map(p => p.label)).toEqual(['NOVO', 'WIDEBED']);
  });
});

describe('Attendance Excel file', () => {
  it('Daily: one line per person per day with one plain status', () => {
    const rows = E.dailyRows(report);
    expect(rows.length).toBe(12);
    expect(col(rows, 4)).toEqual(['Late', 'Present', 'No clock-out', 'Public holiday', 'Absent', 'Rest day',
      'Short hours', 'Absent', 'Absent', 'Public holiday', 'Absent', 'Rest day']);
    expect(rows[0][15]).toBe('Late: Traffic');
    expect(rows[6][15]).toContain('Fixed by Hana: Forgot to clock out');
    expect(rows[1][5]).toBeCloseTo(9 / 24); expect(rows[1][7]).toBeCloseTo(9 / 24);
    expect([rows[2][7], rows[2][13]]).toEqual(['', '']);   // no hours without a clock-out
  });
  it('Timeline: every step of the day in order, how long each lasted, and the day total at the clock-out', () => {
    const rows = E.timelineRows(report), min = v => (v === '' ? '' : Math.round(v * 1440));
    const day = rows.filter(r => r[0] === rows.find(x => x[4] === 'Visit out')[0] && r[1] === 'Aina');
    expect(day.map(r => [min(r[3]), r[4], r[5], r[6], min(r[7]), min(r[8])])).toEqual([
      [540, 'Clock in', 'WIDEBED', '', 120, ''],
      [660, 'Visit in', 'Off-site: Saikong Kitchen', 'Delivering linen', 90, ''],
      [750, 'Visit out', 'Between visits', '', 30, ''],
      [780, 'Visit in', 'NOVO', '', 120, ''],
      [900, 'Visit in', 'WIDEBED', '', 180, ''],
      [1080, 'Clock out', 'WIDEBED', '', '', 540]]);
    expect(day[1][9]).toBe('Saikong Kitchen, G-23A, United Point Mall');
  });
  it('Timeline: a forgotten clock-out says so and leaves the last step without a length', () => {
    const wed = E.timelineRows(report).filter(r => r[4] === 'No clock-out' || r[5] === 'NOVO').slice(-2);
    expect(wed.map(r => [r[4], r[7], r[8]])).toEqual([['Visit in', '', ''], ['No clock-out', '', '']]);
  });
  it('Timeline: two clock-ins in a day keep both, with one day total', () => {
    const recs = [rec('a', MON, '09:00', '12:00'), rec('a', MON, '14:00', '18:00', { id: `a_${MON}_s2`, session: 2 })];
    const two = A.dailyReport({ records: recs, staff: [], holidays: {}, cfg: A.DEFAULT_CFG, from: MON, to: MON, today: TUE, firstDay: MON, deptLabel: x => x });
    expect(E.timelineRows(two).map(r => [r[4], r[8] === '' ? '' : Math.round(r[8] * 1440)])).toEqual([['Clock in', ''], ['Clock out', ''], ['Clock in', ''], ['Clock out', 420]]);
  });
  it('Summary matches the page totals', () => {
    const rows = E.summaryRows(report), t = A.reportTotals(report), sum = i => col(rows, i).reduce((a, b) => a + b, 0);
    expect([sum(2), sum(3), sum(5), sum(6), sum(8)]).toEqual([t.present, t.late, t.short, t.absent, t.noClockOut]);
    expect(Math.round(sum(11) * 1440)).toBe(t.minutes);
  });
  it('writes a file that opens again: four sheets, filters, frozen headings, real dates', () => {
    const bytes = E.attendanceFile(report, XLSX, 'now');
    const wb = XLSX.read(bytes, { type: 'array', cellNF: true, cellFormula: true });
    expect(wb.SheetNames).toEqual(['Summary', 'Daily', 'Timeline', 'Payroll']);
    expect(wb.Sheets.Daily['!merges'] || []).toEqual([]);
    expect(wb.Sheets.Daily['!autofilter'].ref).toBe('A1:P13');
    expect(wb.Sheets.Daily.A2.w).toBe('07 Dec 2026');
    expect(wb.Sheets.Daily.F2.w).toBe('09:20');
    expect([wb.Sheets.Timeline.D2.w, wb.Sheets.Timeline.H2.w, wb.Sheets.Timeline.I3.w]).toEqual(['9:20 AM', '9h 10m', '9h 10m']);
    expect(wb.Sheets.Summary.C8.f).toBe('SUM(C6:C7)');
    const zip = XLSX.CFB.read(bytes, { type: 'array' });
    const xml = n => new TextDecoder().decode(new Uint8Array(XLSX.CFB.find(zip, `/xl/worksheets/sheet${n}.xml`).content));
    expect(xml(2)).toContain('<pane xSplit="3" ySplit="1" topLeftCell="D2"');
    expect(xml(4)).toContain('<pane xSplit="1" ySplit="5" topLeftCell="B6"');
  });
  it('Payroll: totals match the report, one font, plain days all the same height', () => {
    const ws = E.payrollSheet(report, XLSX, 'now').ws, cells = Object.keys(ws).filter(k => k[0] !== '!');
    const totals = cells.filter(k => ws[k].v === 'Total').map(k => k.slice(1)), t = A.reportTotals(report);
    expect(totals).toHaveLength(2);
    expect(totals.reduce((n, r) => n + ws[`K${r}`].v, 0)).toBe(t.minutes);
    expect(totals.reduce((n, r) => n + ws[`M${r}`].v, 0)).toBe(t.absent);
    expect(ws[`K${totals[0]}`].f).toBe(`SUM(K7:K${totals[0] - 1})`);
    expect([...new Set(cells.map(k => ws[k].s.font.name))]).toEqual(['Calibri']);
    expect([7, 10, 11, 12].map(r => ws['!rows'][r - 1].hpt)).toEqual([24, 24, 24, 24]);
    expect([ws.F7.v, ws.I9.v, ws.O9.v, ws.D10.v]).toEqual(['Late 20 Mins', 'Missing', 'Missing clock-out', 'Public Holiday: Test Day']);
  });
  it('dates with nothing in them still give a file', () => {
    const none = A.dailyReport({ records: [], staff: [], holidays: {}, cfg: A.DEFAULT_CFG, from: MON, to: MON, today: TUE, firstDay: MON, deptLabel: x => x });
    const wb = XLSX.read(E.attendanceFile(none, XLSX, 'now'), { type: 'array' });
    expect(wb.Sheets.Timeline.A2.v).toBe('No clock-ins in these dates.');
  });
});
