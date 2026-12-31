import { describe, it, expect } from 'vitest';
import { overpaid, amountFields, rowsWith, carryNow } from '../change-amount.js';
import { monthRows } from '../month-pay.js';

const short = { arrival: '2026-12-27', departure: '2027-01-02', rental: 10000, rentType: 'Monthly' };
const oneMonth = { arrival: '2026-12-01', departure: '2026-12-05', rental: 1000, rentType: 'Daily' };
const lease = { arrival: '2026-12-01', departure: '2027-03-01', monthlyRent: 2000, rental: 2000, rentType: 'Monthly' };
const pay = (amount, m) => ({ status: 'Checked', amount, forMonth: m, date: `${m}-01` });

describe('change amount', () => {
  it('a monthly booking turned daily changes the total and the type of rent', () => {
    expect(amountFields(short, 5292)).toEqual({ rental: 5292, monthlyRent: 0, longTerm: false, rentType: 'Daily' });
  });
  it('a lease changes the monthly rent', () => {
    expect(amountFields(lease, '1800')).toEqual({ rental: 1800, monthlyRent: 1800, longTerm: true });
  });
  it('saves carry forward only when it differs from what happens today', () => {
    expect(carryNow(short)).toBe(false);
    expect(carryNow(lease)).toBe(true);
    expect(amountFields(lease, 1800, true).carryForward).toBeUndefined();
    expect(amountFields(lease, 1800, false).carryForward).toBe(false);
    expect(amountFields(short, 3000, true).carryForward).toBe(true);
  });
  it('finds what is paid over a new total, and whether it has a month to go to', () => {
    expect(overpaid(short, 3000, [pay(3500, '2026-12')])).toMatchObject({ total: 500, movable: 500 });
    expect(overpaid(oneMonth, 800, [pay(1000, '2026-12')])).toMatchObject({ total: 200, movable: 0 });
    expect(overpaid(short, 3000, [pay(3000, '2026-12')]).total).toBe(0);
  });
  it('a short stay carries only when ticked', () => {
    const p = [pay(3500, '2026-12')];
    expect(rowsWith(short, 3000, p)[1]).toMatchObject({ paid: 0 });
    expect(rowsWith(short, 3000, p)[1].carryIn).toBeUndefined();
    expect(rowsWith(short, 3000, p, true)[1]).toMatchObject({ carryIn: 500, status: 'paid' });
  });
  it('a lease with carry off keeps the extra on its month', () => {
    const p = [pay(2200, '2026-12')];
    expect(rowsWith(lease, 1800, p, true)[1]).toMatchObject({ carryIn: 400, status: 'part' });
    const off = rowsWith(lease, 1800, p, false);
    expect(off[0]).toMatchObject({ status: 'paid', carryOut: 0 });
    expect(off[1]).toMatchObject({ carryIn: 0, status: 'unpaid' });
  });
  it('an untouched lease still carries', () => {
    const rows = monthRows({ long: true, arrival: lease.arrival, departure: lease.departure, rent: 2000 }, [pay(2500, '2026-12')]);
    expect(rows[1].carryIn).toBe(500);
  });
});
