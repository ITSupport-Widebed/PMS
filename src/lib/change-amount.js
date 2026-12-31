// Portfolio › Bookings › a booking › Change amount (31 Dec 2026, Khairul): what is changed, and how much is paid over the
// new figure. A lease changes its monthly rent (every month), a short stay its total rental.
import { monthRows } from './month-pay.js';
import { leaseNights } from './lease-term.js';

const r3 = n => Math.round(n * 1000) / 1000;

export const isLeaseStay = b => leaseNights(b?.arrival, b?.departure) >= 30;
export const currentAmount = b => Number(isLeaseStay(b) ? b.monthlyRent || b.rental : b.rental) || 0;
// What a booking does today when nobody has ticked or unticked carry forward
export const carryNow = b => (isLeaseStay(b) ? b.carryForward !== false : b.carryForward === true);

// The month rows with a new figure; carry decides where an overpayment goes (lib/month-pay.js)
export function rowsWith(b, amount, payments, carry) {
  return monthRows({ long: isLeaseStay(b), arrival: b.arrival, departure: b.departure, earlyTermination: b.earlyTermination,
    extraNight: !!b.extraNight, rent: amount, rental: amount, monthCharges: b.monthCharges || {}, carry }, payments);
}

// Checked payments over the new figure, month by month, before anything is carried.
// { total, movable (the part with a later month to go to), months: [rows paid over], next (the row after the only one) }
export function overpaid(b, amount, payments = []) {
  const rows = rowsWith(b, amount, payments, false), months = [];
  let total = 0, movable = 0;
  rows.forEach((row, i) => {
    const over = r3(row.paid - (row.due + row.extra));
    if (!(over > 0.004)) return;
    total = r3(total + over);
    if (i < rows.length - 1) movable = r3(movable + over);
    months.push({ ...row, over, next: rows[i + 1] || null });
  });
  return { total, movable, months, count: rows.length };
}

// The fields a change writes. carry: true / false when the tick was shown, else undefined (left as it is).
export function amountFields(b, amount, carry) {
  const long = isLeaseStay(b), value = Math.round(Number(amount) * 100) / 100;
  const out = { rental: value, monthlyRent: long ? value : 0, longTerm: long };
  // The Type of rent follows when the stay has crossed between short and long (e.g. monthly changed to daily)
  if (!long && b.rentType !== 'Daily') out.rentType = 'Daily';
  if (long && b.rentType === 'Daily') out.rentType = leaseNights(b.arrival, b.departure) >= 365 ? 'Yearly' : 'Monthly';
  if (carry !== undefined && carry !== carryNow(b)) out.carryForward = carry;
  return out;
}
