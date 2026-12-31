// The Attendance page's Excel file (30 Dec 2026, Crane). Four sheets, all drawn from dailyReport():
//   Summary: one line per person, with a total line
//   Daily:   one line per person per day, no merged cells, so it filters, sorts and pivots
//   Timeline: one line per step of each day, as on the page: clock in, visit in, visit out, clock out, and how long each lasted
//   Payroll: the CLOCK_IN_PAYROLL.xlsx columns and colours, one font and lined up (31 Dec 2026)
// Dates, times and hours are real Excel values, not text.
import { clock, daySteps, dayStepsText, hhmm, placeHoursShort, placeShort, reportTotals, sheetPair, weekday, DAY_NAMES, OFFSITE } from './attendance.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DATE = 'dd mmm yyyy', TIME = 'hh:mm', HOURS = '[h]:mm', CLOCK = 'h:mm AM/PM', SPENT = '[h]"h" mm"m"';
const DAY_MS = 86400000;

const excelDate = key => Date.parse(`${key}T00:00:00Z`) / DAY_MS + 25569;
const excelTime = text => { const [h, m] = String(text || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? (h * 60 + m) / 1440 : ''; };
const excelHours = min => (min == null ? '' : min / 1440);
const peopleOf = report => report.groups.flatMap(g => g.people);
const hm = min => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;

// ---------- What goes in each sheet ----------
// One plain word per day, so the Status column can be filtered; the details go to Remarks.
export function dayStatus(row) {
  if (row.type === 'span') return row.holiday ? 'Public holiday' : 'Rest day';
  if (row.type === 'leave') return 'Leave';
  if (row.type === 'absent') return 'Absent';
  if (row.type !== 'work') return '';
  if (row.open) return row.statusKind === 'working' ? 'Working' : 'No clock-out';
  if (!row.workDay) return 'Off day work';
  if (row.lateMin != null) return 'Late';
  return row.statusKind === 'short' ? 'Short hours' : 'Present';
}
export function dayRemarks(row) {
  const sessions = row.att?.sessions || [], first = sessions[0];
  const fixes = sessions.filter(s => s.editNote).map(s => `Fixed by ${s.editedByName || 'HR'}: ${s.editNote}`);
  const last = row.pairs?.[row.pairs.length - 1];
  return [
    row.holiday,
    row.type === 'leave' ? row.status : row.leaveText,
    row.lateMin != null && first?.lateReason ? `Late: ${first.lateReason}` : '',
    row.statusKind === 'short' ? row.status : '',
    last?.outKind === 'early' ? last.outResult.replace(' · Off-site', '') : '',
    sessions.length > 1 ? `${sessions.length} clock-ins: ${sessions.map(s => `${clock(s.clockIn)} – ${s.clockOut ? clock(s.clockOut) : '…'}`).join(', ')}` : '',
    ...fixes
  ].filter(Boolean).join(' · ');
}

export const summaryRows = report => peopleOf(report).map(p => {
  const work = p.rows.filter(r => r.type === 'work');
  return [p.name, p.position, work.length, work.filter(r => r.lateMin != null).length, p.totals.late,
    work.filter(r => r.statusKind === 'short').length, p.totals.absent, p.totals.leave,
    work.filter(r => r.pairs.some(x => x.outKind === 'missing')).length, work.filter(r => r.offsite).length,
    work.reduce((t, r) => t + r.checkins, 0), excelHours(p.totals.work), placeHoursShort(p.totals.places)];
});

// Days that haven't happened yet, or are from before someone started, are left out.
// A day with no clock-out has no hours, so none by place either (they would count up to now).
export const dailyRows = report => peopleOf(report).flatMap(p => p.rows.filter(r => r.type !== 'blank').map(r => {
  const x = r.type === 'work' ? sheetPair(r) : null;
  return [excelDate(r.key), DAY_NAMES[weekday(r.key)], p.name, p.position, dayStatus(r), excelTime(x?.inTime), excelTime(x?.outTime),
    x ? excelHours(r.workMin) : '', r.lateMin || '', r.absent || '', r.leave || '',
    { v: x?.inPlace || '', url: x?.inOff ? x.inMap : '' }, { v: x?.outPlace || '', url: x?.outOff ? x.outMap : '' },
    !r.open && x?.places?.length ? placeHoursShort(x.places) : '', r.checkins || '', dayRemarks(r)];
}));

// "Time spent" is how long that step lasted, until the next line. The day's total is on its last clock-out.
export const timelineRows = report => peopleOf(report).flatMap(p => p.rows.filter(r => r.type === 'work').flatMap(r => daySteps(r).map(s =>
  [excelDate(r.key), p.name, p.position, s.at == null ? '' : excelTime(hhmm(s.at)), s.event, s.place, s.note, excelHours(s.minutes), excelHours(s.total),
    s.address, s.map ? { v: 'Open map', url: s.map } : ''])));

// ---------- How it looks ----------
const GREEN = '1F5A3A', LINE = { style: 'thin', color: { rgb: 'D9DED6' } };
const EDGE = { top: LINE, bottom: LINE, left: LINE, right: LINE };
const FONT = 'Calibri';
const HEAD = { font: { name: FONT, sz: 11, bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: GREEN } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: EDGE };
const TOTAL = { font: { name: FONT, sz: 11, bold: true }, fill: { patternType: 'solid', fgColor: { rgb: 'E6EFE6' } }, border: EDGE };
const STATUS_FILL = { Late: 'FFF2CC', 'Short hours': 'FFF2CC', Absent: 'F8CBAD', 'No clock-out': 'F8CBAD', Leave: 'DDEBF7', 'Rest day': 'EDEDED', 'Public holiday': 'EDEDED' };

// cols: [heading, width, { fmt, left, sum }]. A cell is a value or { v, url }.
const SUMMARY = [['Name', 30, { left: 1 }], ['Department', 24, { left: 1 }], ['Days worked', 10, { sum: 1 }], ['Late days', 9, { sum: 1 }],
  ['Late (min)', 9, { sum: 1 }], ['Short days', 9, { sum: 1 }], ['Absent days', 9, { sum: 1 }], ['Leave days', 9, { sum: 1 }],
  ['No clock-out', 10, { sum: 1 }], ['Off-site days', 10, { sum: 1 }], ['Visits', 8, { sum: 1 }], ['Hours worked', 11, { sum: 1, fmt: HOURS }],
  ['Hours by place', 60, { left: 1 }]];
const DAILY = [['Date', 13, { fmt: DATE }], ['Day', 6, {}], ['Name', 30, { left: 1 }], ['Department', 24, { left: 1 }], ['Status', 15, {}],
  ['Clock in', 9, { fmt: TIME }], ['Clock out', 9, { fmt: TIME }], ['Hours', 8, { fmt: HOURS }], ['Late (min)', 9, {}], ['Absent', 8, {}], ['Leave', 8, {}],
  ['Clock-in place', 34, { left: 1 }], ['Clock-out place', 34, { left: 1 }], ['Hours by place', 70, { left: 1 }], ['Visits', 8, {}], ['Remarks', 60, { left: 1 }]];
const TIMELINE = [['Date', 13, { fmt: DATE }], ['Name', 30, { left: 1 }], ['Department', 22, { left: 1 }], ['Time', 10, { fmt: CLOCK }], ['Event', 19, {}],
  ['Place', 36, { left: 1 }], ['Purpose', 36, { left: 1 }], ['Time spent', 11, { fmt: SPENT }], ['Day total', 11, { fmt: SPENT }],
  ['Address', 60, { left: 1 }], ['Map', 11, {}]];
const EVENT_FILL = { 'Clock in': 'E2EFDA', 'Clock out': 'E2EFDA', 'Visit in': 'DDEBF7', 'Visit out': 'EDEDED', 'No clock-out': 'F8CBAD', 'Not clocked out yet': 'FFF2CC' };

function tableSheet(XLSX, { cols, rows, title = [], total = false, statusCol = -1, fills = STATUS_FILL, newBlock = () => false, empty = '' }) {
  const ws = {}, at = (r, c) => XLSX.utils.encode_cell({ r, c }), last = cols.length - 1;
  const put = (r, c, v, s, more = {}) => { ws[at(r, c)] = { t: typeof v === 'number' ? 'n' : 's', v: v ?? '', s, ...more }; };
  title.forEach((text, r) => put(r, 0, text, { font: { name: FONT, sz: r ? 11 : 16, bold: !r, color: { rgb: r ? '595959' : GREEN } } }));
  const head = title.length ? title.length + 1 : 0;   // one empty line under the title
  cols.forEach(([text], c) => put(head, c, text, HEAD));
  rows.forEach((row, i) => cols.forEach(([, , o], c) => {
    const border = i && newBlock(row, rows[i - 1]) ? { ...EDGE, top: { style: 'medium', color: { rgb: GREEN } } } : EDGE;
    const cell = row[c], url = cell?.url || '', v = cell && typeof cell === 'object' ? cell.v : cell;
    const fill = c === statusCol ? fills[v] : '';
    put(head + 1 + i, c, v, {
      font: { name: FONT, sz: 11, ...(url ? { color: { rgb: '0563C1' }, underline: true } : {}) }, border,
      alignment: { horizontal: o.left ? 'left' : 'center', vertical: 'center' },
      ...(o.fmt ? { numFmt: o.fmt } : {}), ...(fill ? { fill: { patternType: 'solid', fgColor: { rgb: fill } } } : {})
    }, url ? { l: { Target: url, Tooltip: 'Open the spot on Google Maps' } } : {});
  }));
  let end = head + rows.length;
  if (!rows.length && empty) put(++end, 0, empty, { font: { name: FONT, sz: 11, italic: true } });
  if (rows.length) ws['!autofilter'] = { ref: `${at(head, 0)}:${at(end, last)}` };
  if (total && rows.length) {
    end++;
    cols.forEach(([, , o], c) => {
      const s = { ...TOTAL, alignment: { horizontal: o.left ? 'left' : 'center' }, ...(o.fmt ? { numFmt: o.fmt } : {}) };
      if (o.sum) put(end, c, rows.reduce((t, r) => t + (r[c] || 0), 0), s, { f: `SUM(${at(head + 1, c)}:${at(end - 1, c)})` });
      else put(end, c, c ? '' : 'Total', s);
    });
  }
  ws['!ref'] = `A1:${at(end, last)}`;
  ws['!cols'] = cols.map(([, wch]) => ({ wch }));
  ws['!rows'] = []; ws['!rows'][head] = { hpt: 32 };
  return { ws, freeze: { rows: head + 1, cols: cols.findIndex(([text]) => text === 'Name') + 1 } };
}

// ---------- Payroll ----------
// The payroll file's columns, in its order: [heading, width]. Work Duration and Late are whole minutes, as payroll has them.
const PAY_COLS = [['Name', 24], ['Position', 22], ['Attendance Date', 16], ['Attendance Shift', 18],
  ['Punch Time', 10], ['Result', 18], ['Location', 62], ['Punch Time', 10], ['Result', 18], ['Location', 40],
  ['Work Duration (Minutes)', 13], ['Late for (Minutes)', 11], ['Absent Days', 9], ['Leave Days', 9], ['Status', 26]];
const [P_NAME, P_POS, P_DATE, P_SHIFT, P_IN, P_IN_RES, P_IN_LOC, P_OUT, P_OUT_RES, P_OUT_LOC, P_WORK, P_LATE, P_ABSENT, P_LEAVE, P_STATUS] = PAY_COLS.keys();
const BLACK = { style: 'thin', color: { rgb: '000000' } }, BOX = { top: BLACK, bottom: BLACK, left: BLACK, right: BLACK };
const pay = ({ fill = '', color = '', sz = 11, bold = false, left = false, box = true } = {}) => ({
  font: { name: FONT, sz, bold, ...(color ? { color: { rgb: color } } : {}) }, ...(fill ? { fill: { patternType: 'solid', fgColor: { rgb: fill } } } : {}),
  alignment: { horizontal: left ? 'left' : 'center', vertical: 'center', wrapText: true, ...(left ? { indent: 1 } : {}) }, ...(box ? { border: BOX } : {}) });
const STATUS_COLOR = { short: 'FFFFCC', missing: 'FF8080', absent: 'FF8080', leave: 'CCE5FF' };
// Off-site shows the short name; the full address is on the Daily and Timeline sheets, the exact spot on the map link
const payPlace = (place, off, address) => (off && address ? `${OFFSITE}: ${placeShort(address)}` : place || '').toUpperCase();

export function payrollSheet(report, XLSX, generatedAt) {
  const ws = {}, merges = [], heights = [], last = PAY_COLS.length - 1, at = (r, c) => XLSX.utils.encode_cell({ r, c });
  const put = (r, c, v, s, more = {}) => { ws[at(r, c)] = { t: typeof v === 'number' ? 'n' : 's', v: v ?? '', s, ...more }; };
  const merge = (r1, c1, r2, c2) => { if (r1 !== r2 || c1 !== c2) merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }); };
  const bar = (r, text, s, hpt) => { PAY_COLS.forEach((_, c) => put(r, c, c ? '' : text, s)); merge(r, 0, r, last); heights[r] = { hpt }; };

  bar(0, `Daily Report From: ${report.from} to ${report.to}`, pay({ sz: 20, bold: true, fill: 'CCFFFF', color: '008080' }), 32);
  bar(1, `Generated At: ${generatedAt}`, pay({ fill: 'CCFFFF', color: '008080' }), 20);
  const H = pay({ bold: true, fill: 'FFFFCC' });
  PAY_COLS.forEach(([text], c) => {
    const pair = c >= P_IN && c <= P_OUT_LOC;
    put(2, c, pair ? { [P_IN]: 'Clock In', [P_OUT]: 'Clock Out' }[c] : text, H); put(3, c, pair ? text : '', H);
    if (!pair) merge(2, c, 3, c);
  });
  merge(2, P_IN, 2, P_IN_LOC); merge(2, P_OUT, 2, P_OUT_LOC);
  heights[2] = { hpt: 20 }; heights[3] = { hpt: 20 };
  bar(4, '', pay({ fill: '000000' }), 6);

  let r = 5;
  report.groups.forEach((g, i) => {
    if (i) heights[r++] = { hpt: 10 };                                       // a gap between departments
    put(r, 0, g.title, pay({ sz: 12, bold: true, left: true, box: false })); merge(r, 0, r, last); heights[r++] = { hpt: 22 };
    for (const p of g.people) {
      const first = r;
      for (const row of p.rows) {
        const cells = PAY_COLS.map(() => ['']), set = (c, v, look, more) => { cells[c] = [v ?? '', look, more]; };
        set(P_NAME, r === first ? p.name : ''); set(P_POS, r === first ? p.position : '');
        set(P_DATE, row.date, row.type === 'span' ? { color: 'FF0000' } : {});
        if (row.type === 'span') {                                           // rest days and holidays: one bar
          for (let c = P_SHIFT; c <= last; c++) set(c, c === P_SHIFT ? row.text : '', { fill: row.fill });
          merge(r, P_SHIFT, r, last);
        } else {
          const x = sheetPair(row), steps = x?.places?.length ? dayStepsText(row) : '';
          const link = (url, on) => (on && url ? { l: { Target: url, Tooltip: 'Open the spot on Google Maps' } } : {});
          const color = STATUS_COLOR[row.statusKind] || '';
          set(P_SHIFT, row.shift);
          if (x) {
            const offIn = x.inOff || row.offsite && !!steps, offOut = x.outOff && !!x.outTime;
            const z = row.pairs[row.pairs.length - 1].rec;
            set(P_IN, x.inTime); set(P_IN_RES, x.inResult, { fill: x.inFill });
            set(P_IN_LOC, steps || payPlace(x.inPlace, x.inOff, x.rec.clockInPlace), { left: !!steps, fill: offIn ? 'CCFFFF' : '' }, link(x.inMap, x.inOff));
            set(P_OUT, x.outTime); set(P_OUT_RES, x.outResult, { fill: x.outFill });
            set(P_OUT_LOC, payPlace(x.outPlace, offOut, z.clockOutPlace), { fill: offOut ? 'CCFFFF' : '' }, link(x.outMap, offOut));
            set(P_WORK, row.workMin);
          } else if (row.type === 'absent' || row.type === 'leave') set(P_IN_RES, row.type === 'leave' ? row.status : 'Absent', { fill: color });
          set(P_LATE, row.lateMin); set(P_ABSENT, row.absent || ''); set(P_LEAVE, row.leave || '');
          set(P_STATUS, [row.status, row.leaveText].filter(Boolean).join(' · '), { fill: color || (row.leaveText ? 'CCE5FF' : '') });
        }
        // Every day is the same height, and grows only when a cell needs more lines
        const lines = ([v], c) => (row.type === 'span' || c <= P_POS ? 1 : String(v).split('\n').reduce((t, line) => t + Math.max(1, Math.ceil(line.length / (PAY_COLS[c][1] - 2))), 0));
        cells.forEach(([v, look, more], c) => put(r, c, v, pay(look), more));
        heights[r] = { hpt: Math.max(24, 15 * Math.max(...cells.map(lines)) + 8) };
        r++;
      }
      merge(first, P_NAME, r - 1, P_NAME); merge(first, P_POS, r - 1, P_POS);   // name and position span the person's days
      // Total line: formulas, so edits in Excel add up
      const T = pay({ fill: '000000', color: 'FFFF00', bold: true });
      const sums = { [P_WORK]: p.totals.work, [P_LATE]: p.totals.late, [P_ABSENT]: p.totals.absent, [P_LEAVE]: p.totals.leave };
      PAY_COLS.forEach((_, c) => { const L = XLSX.utils.encode_col(c); put(r, c, sums[c] ?? (c ? '' : 'Total'), T, c in sums ? { f: `SUM(${L}${first + 1}:${L}${r})` } : {}); });
      merge(r, P_NAME, r, P_IN_LOC + 3); heights[r++] = { hpt: 22 };
    }
  });
  if (r === 5) { put(r, 0, 'No attendance in these dates.', pay({ left: true, box: false })); merge(r, 0, r, last); r++; }
  ws['!ref'] = `A1:${at(r - 1, last)}`;
  ws['!merges'] = merges; ws['!rows'] = heights; ws['!cols'] = PAY_COLS.map(([, wch]) => ({ wch }));
  return { ws, freeze: { rows: 5, cols: 1 } };
}

export function attendanceSheets(report, XLSX, generatedAt) {
  const t = reportTotals(report), people = peopleOf(report).length;
  return [
    { name: 'Summary', ...tableSheet(XLSX, { cols: SUMMARY, rows: summaryRows(report), total: true, title: [
      'Attendance report', `${report.from} to ${report.to} · ${people} staff · ${hm(t.minutes)} worked`, `Generated ${generatedAt}`] }) },
    { name: 'Daily', ...tableSheet(XLSX, { cols: DAILY, rows: dailyRows(report), statusCol: 4, empty: 'No attendance in these dates.' }) },
    // a line across the sheet where the next person or day starts
    { name: 'Timeline', ...tableSheet(XLSX, { cols: TIMELINE, rows: timelineRows(report), statusCol: 4, fills: EVENT_FILL,
      newBlock: (row, prev) => row[0] !== prev[0] || row[1] !== prev[1], empty: 'No clock-ins in these dates.' }) },
    { name: 'Payroll', ...payrollSheet(report, XLSX, generatedAt) }
  ];
}

// The library can't write frozen panes, so they are put into the finished file's sheet XML.
function freezePanes(XLSX, bytes, panes) {
  const zip = XLSX.CFB.read(new Uint8Array(bytes), { type: 'array' });
  panes.forEach((p, i) => {
    if (!p) return;
    const file = XLSX.CFB.find(zip, `/xl/worksheets/sheet${i + 1}.xml`);
    const xml = new TextDecoder().decode(new Uint8Array(file.content));
    const cell = XLSX.utils.encode_cell({ r: p.rows, c: p.cols });
    const pane = `<pane xSplit="${p.cols}" ySplit="${p.rows}" topLeftCell="${cell}" activePane="bottomRight" state="frozen"/>`;
    file.content = new TextEncoder().encode(xml.replace(/<sheetView ([^>]*?)\/>/, `<sheetView $1>${pane}</sheetView>`));
    file.size = file.content.length;
  });
  return new Uint8Array(XLSX.CFB.write(zip, { type: 'array', fileType: 'zip', compression: true }));
}

export function attendanceFile(report, XLSX, generatedAt) {
  const sheets = attendanceSheets(report, XLSX, generatedAt), wb = XLSX.utils.book_new();
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, s.ws, s.name);
  return freezePanes(XLSX, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), sheets.map(s => s.freeze));
}
