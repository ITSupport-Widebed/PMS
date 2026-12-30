// The Attendance page's Excel file (30 Dec 2026, Crane). Four sheets, all drawn from dailyReport():
//   Summary: one line per person, with a total line
//   Daily:   one line per person per day, no merged cells, so it filters, sorts and pivots
//   Visits:  one line per Visit In from the attendance app: where, why, in, out, how long
//   Payroll: the CLOCK_IN_PAYROLL.xlsx layout as before (attendance.js reportSheet)
// Dates, times and hours are real Excel values, not text.
import { clock, hhmm, placeHoursShort, placeShort, reportSheet, reportTotals, sheetPair, toMs, weekday, DAY_NAMES } from './attendance.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DATE = 'dd mmm yyyy', TIME = 'hh:mm', HOURS = '[h]:mm';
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

// When a visit has no Visit Out it ends where the hours do: at the next Visit In or the clock-out. "Ended by" says which.
export const visitRows = report => peopleOf(report).flatMap(p => p.rows.filter(r => r.type === 'work').flatMap(r => {
  let n = 0;
  return r.pairs.flatMap(x => x.stops.flatMap((s, i) => {
    if (!s.checkIn) return [];
    const next = x.stops[i + 1], out = toMs(x.rec.clockOut);
    const end = next ? next.at : out;
    const ended = next ? (next.visitOut ? 'Visit out' : 'Next visit') : out != null ? 'Clock out' : 'Not ended';
    return [[excelDate(r.key), p.name, p.position, ++n, s.offsite ? placeShort(s.detail) || 'Off-site' : s.label, s.offsite ? 'Off-site' : 'Company location',
      s.note, excelTime(hhmm(s.at)), end == null ? '' : excelTime(hhmm(end)), end == null ? '' : excelHours(s.minutes), ended,
      s.offsite ? s.detail : '', s.map ? { v: 'Open map', url: s.map } : '']];
  }));
}));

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
const VISITS = [['Date', 13, { fmt: DATE }], ['Name', 30, { left: 1 }], ['Department', 24, { left: 1 }], ['Visit no.', 8, {}], ['Place', 30, { left: 1 }],
  ['Type', 18, {}], ['Purpose', 40, { left: 1 }], ['Visit in', 9, { fmt: TIME }], ['Visit out', 9, { fmt: TIME }], ['Time there', 10, { fmt: HOURS }],
  ['Ended by', 12, {}], ['Address', 60, { left: 1 }], ['Map', 11, {}]];

function tableSheet(XLSX, { cols, rows, title = [], total = false, statusCol = -1, empty = '' }) {
  const ws = {}, at = (r, c) => XLSX.utils.encode_cell({ r, c }), last = cols.length - 1;
  const put = (r, c, v, s, more = {}) => { ws[at(r, c)] = { t: typeof v === 'number' ? 'n' : 's', v: v ?? '', s, ...more }; };
  title.forEach((text, r) => put(r, 0, text, { font: { name: FONT, sz: r ? 11 : 16, bold: !r, color: { rgb: r ? '595959' : GREEN } } }));
  const head = title.length ? title.length + 1 : 0;   // one empty line under the title
  cols.forEach(([text], c) => put(head, c, text, HEAD));
  rows.forEach((row, i) => cols.forEach(([, , o], c) => {
    const cell = row[c], url = cell?.url || '', v = cell && typeof cell === 'object' ? cell.v : cell;
    const fill = c === statusCol ? STATUS_FILL[v] : '';
    put(head + 1 + i, c, v, {
      font: { name: FONT, sz: 11, ...(url ? { color: { rgb: '0563C1' }, underline: true } : {}) }, border: EDGE,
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

export function attendanceSheets(report, XLSX, generatedAt) {
  const t = reportTotals(report), people = peopleOf(report).length;
  return [
    { name: 'Summary', ...tableSheet(XLSX, { cols: SUMMARY, rows: summaryRows(report), total: true, title: [
      'Attendance report', `${report.from} to ${report.to} · ${people} staff · ${hm(t.minutes)} worked`, `Generated ${generatedAt}`] }) },
    { name: 'Daily', ...tableSheet(XLSX, { cols: DAILY, rows: dailyRows(report), statusCol: 4, empty: 'No attendance in these dates.' }) },
    { name: 'Visits', ...tableSheet(XLSX, { cols: VISITS, rows: visitRows(report), empty: 'No visits in these dates.' }) },
    { name: 'Payroll', ws: reportSheet(report, XLSX, generatedAt) }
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
