// What is due and paid on each month of a booking (29 Dec 2026, Khairul). One place for the booking's Payments tab and
// Offline Payments' For month list, so the two agree: a month is rent plus its charges, only Checked payments count, and a
// lease carries what is paid over a month to the next one.
import { payCounts, withCarry, duePaidParts, duePaidOf } from './booking-pay.js';
import { leaseMonths, leaseSlot, leaseKey } from './booking-invoice.js';

const r3 = n => Math.round(n * 1000) / 1000;
const sumOf = list => (list || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);

// term: { long, arrival, departure, earlyTermination, extraNight, rent (a month, leases), rental (short stays), monthCharges,
//         carry (the booking's carryForward, 31 Dec 2026: a lease carries unless false, a short stay only when true) }
// Rows in order: { m, k (the key For month is saved as), paid, due (rent), extra (charges), charges, status
// 'paid' | 'part' | 'unpaid' }; a lease's rows also have from, to, label, carryIn, carryOut.
export function monthRows(term, payments = []) {
  const { long, arrival, departure, monthCharges = {} } = term;
  if (!arrival || !departure) return [];
  if (long) {
    const ms = leaseMonths({ arrival, departure, earlyTermination: term.earlyTermination, extraNight: !!term.extraNight }, term.rent);
    if (!ms.length) return [];
    const rows = ms.map((x, i) => ({ m: x.m, k: leaseKey(ms, i), from: x.from, to: x.to, label: x.label, paid: 0, due: x.rent, extra: 0, charges: [] }));
    payments.filter(payCounts).forEach(p => duePaidParts(p).forEach(part => { rows[leaseSlot(ms, part.m)].paid += part.amount; }));
    Object.entries(monthCharges).sort(([a], [b]) => a.localeCompare(b)).forEach(([m, list]) => (list || []).forEach((x, j) => {
      const row = rows[leaseSlot(ms, m)]; row.extra += Number(x.amount) || 0; row.charges.push({ m, j, x });
    }));
    rows.forEach(row => { row.paid = r3(row.paid); row.extra = r3(row.extra); });
    return withCarry(rows.map(c => ({ ...c, due: c.due + c.extra })), term.carry !== false).map((c, i) => ({ ...rows[i], carryIn: c.carryIn, carryOut: c.carryOut, status: c.status }));
  }
  // Short stay: the whole rental is due in the check-in month and every Checked payment counts there
  const out = [], last = departure.slice(0, 7);
  let [y, mo] = arrival.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < 48; i++, mo++) {
    if (mo > 12) { mo = 1; y++; }
    const m = `${y}-${String(mo).padStart(2, '0')}`; if (m > last) break;
    const paid = i === 0 ? payments.filter(payCounts).reduce((s, p) => s + duePaidOf(p), 0) : 0;
    const due = i === 0 ? Number(term.rental) || 0 : 0, extra = sumOf(monthCharges[m]), all = due + extra;
    out.push({ m, k: m, paid, due, extra, charges: (monthCharges[m] || []).map((x, j) => ({ m, j, x })),
      status: all > 0 ? (paid >= all - 0.005 ? 'paid' : paid > 0 ? 'part' : 'unpaid') : (paid > 0 ? 'paid' : 'unpaid') });
  }
  if (term.carry !== true) return out;
  return withCarry(out.map(c => ({ ...c, due: c.due + c.extra }))).map((c, i) => ({ ...out[i], carryIn: c.carryIn, carryOut: c.carryOut,
    status: c.due > 0 ? c.status : c.have > 0 ? 'paid' : 'unpaid' }));
}

const fmt = n => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The months that can still be paid for: { keys, notes: { key: { list, under, part } } }, only for months with something
// paid or pending. list: the small line in the drop-down; under: the line below the box; part: part paid.
export function openMonths(term, payments = []) {
  const rows = monthRows(term, payments), waiting = monthRows(term, payments
    .filter(p => p.status === 'Pending' || p.status === 'Edited').map(p => ({ ...p, status: 'Checked' })));
  const keys = [], notes = {};
  rows.forEach((row, i) => {
    const total = row.due + row.extra;
    // A short stay paid in full has no month left, unless a later month still has a charge of its own
    if (total > 0 ? row.status === 'paid' : !term.long && i > 0 && rows[0].status === 'paid') return;
    const have = r3(row.paid + (row.carryIn || 0)), pending = r3(waiting[i].paid);
    keys.push(row.k);
    const part = have > 0 && total > 0, of = part ? `RM ${fmt(have)} of ${fmt(total)}` : '', wait = pending > 0 ? `RM ${fmt(pending)} pending` : '';
    if (part || wait) notes[row.k] = { part, list: [part ? `${of} paid` : '', wait].filter(Boolean).join(' · '),
      under: [of, part ? `RM ${fmt(total - have)} left` : '', wait].filter(Boolean).join(' · ') };
  });
  return { keys, notes };
}
