import { describe, it, expect } from 'vitest';
import { monthRows, openMonths } from '../month-pay.js';

const lease = { long: true, arrival: '2026-12-12', departure: '2027-02-05', rent: 3500,
  monthCharges: { '2026-12': [{ key: 'securityDeposit', amount: 2000 }, { key: 'others', amount: 800 }] } };
const pay = (amount, forMonth, status = 'Checked') => ({ amount, status, parts: [{ type: 'rental', amount, forMonth }] });

describe('openMonths', () => {
  it('keeps a month whose rent is paid but whose charges are not', () => {
    const r = openMonths(lease, [pay(4300, '2026-12')]);
    expect(r.keys).toContain('2026-12');
    expect(r.notes['2026-12']).toEqual({ part: true, list: 'RM 4,300.00 of 6,300.00 paid', under: 'RM 4,300.00 of 6,300.00 · RM 2,000.00 left' });
  });
  it('drops a month once rent and charges are paid, and carries the rest forward', () => {
    const r = openMonths(lease, [pay(6500, '2026-12')]);
    expect(r.keys).not.toContain('2026-12');
    expect(r.notes['2027-01']).toMatchObject({ under: expect.stringMatching(/^RM 200\.00 of /) });
  });
  it('shows what is pending without counting it as paid', () => {
    const r = openMonths(lease, [pay(6300, '2026-12', 'Pending')]);
    expect(r.notes['2026-12']).toEqual({ part: false, list: 'RM 6,300.00 pending', under: 'RM 6,300.00 pending' });
  });
  it('counts an agent commission line towards the month', () => {
    const p = { status: 'Checked', amount: 6300, parts: [{ type: 'rental', amount: 5500, forMonth: '2026-12' }, { type: 'charges', note: 'Agent commission', amount: 800, forMonth: '2026-12' }] };
    expect(monthRows(lease, [p])[0].status).toBe('paid');
  });
  it('leaves no month on a short stay paid in full', () => {
    const short = { long: false, arrival: '2026-12-28', departure: '2027-01-03', rental: 600 };
    expect(openMonths(short, [pay(600, '2026-12')]).keys).toEqual([]);
    expect(openMonths(short, [pay(100, '2026-12')]).keys).toEqual(['2026-12', '2027-01']);
  });
});
