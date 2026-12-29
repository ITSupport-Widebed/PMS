import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/firebase.js', () => ({ db: {} }));
vi.mock('@/lib/finance-data.js', () => ({ audit: () => {}, completedUnitIds: async () => new Set() }));
vi.mock('@/lib/summary-data.js', () => ({ markDirty: () => {} }));
vi.mock('@/lib/states.js', () => ({ stateTag: () => ({}) }));
const { pmsRows, planPmsRent } = await import('../pms-rent.js');

const lease = { id: 'b1', bookingNo: 'WB-1', unitId: 'u1', unitCode: 'A-1', longTerm: true, rentType: 'Monthly', arrival: '2026-11-12', departure: '2027-02-12',
  monthlyRent: 3500, monthCharges: { '2026-11': [{ key: 'agentCommission', label: 'Agent commission', amount: 700 }, { key: 'securityDeposit', amount: 2000 }] } };
const pay = (amount, status = 'Checked') => ({ bookingId: 'b1', status, amount, date: '2026-11-12', parts: [{ type: 'rental', amount, forMonth: '2026-11' }] });
const rows = (payments = []) => pmsRows('p1', '2026-12', [lease], payments);
const only = r => Object.values(r)[0];
const ezee = { unitId: 'u1', reservationNo: '900', nights: 30, arrival: '2026-11-12', departure: '2026-12-12', status: 'active', rawHash: 'h1' };
const plan = (wanted, existing = {}, done = new Set()) => planPmsRent({ wanted, existing, bookings: [lease], done });

describe('pmsRows', () => {
  it('counts a lease month where it ends, at the rent only, whatever was paid', () => {
    const r = only(rows([pay(9000)]));
    expect([r.arrival, r.departure, r.departureMonth, r.allRoomCharges, r.pmsPay]).toEqual(['2026-11-12', '2026-12-12', '2026-12', 3500, '']);
  });
  it('takes the commission off what was received before the rent', () => {
    expect(only(rows())).toMatchObject({ pmsPay: 'unpaid', pmsReceived: 0, allRoomCharges: 3500 });
    expect(only(rows([pay(2700)]))).toMatchObject({ pmsPay: 'part', pmsReceived: 2000 });
    expect(only(rows([pay(4200)])).pmsPay).toBe('');
    expect(only(rows([pay(4200, 'Pending')])).pmsPay).toBe('unpaid');
  });
  it('leaves out cancelled, unfinished and short bookings', () => {
    expect(pmsRows('p1', '2026-12', [{ ...lease, status: 'cancelled' }, { ...lease, status: 'pending' }, { ...lease, longTerm: false }], [])).toEqual({});
  });
});

describe('planPmsRent', () => {
  const wanted = rows(), id = Object.keys(wanted)[0];
  it('adds a row once, then leaves it alone', () => {
    const first = plan(wanted);
    expect(first.count.added).toBe(1);
    expect(plan(wanted, { [id]: first.writes[0].data }).writes).toEqual([]);
  });
  it('keeps what Finance did by hand and completed statements', () => {
    expect(plan(wanted, { [id]: { ...wanted[id], status: 'cancelled', removedByHand: {} } }).writes).toEqual([]);
    const moved = plan(wanted, { [id]: { ...wanted[id], unitId: 'u2', movedByHand: {}, allRoomCharges: 1 } });
    expect(moved.writes[0].data.unitId).toBeUndefined();
    expect(plan(wanted, {}, new Set(['u1'])).writes).toEqual([]);
  });
  it('drops a row whose booking is gone', () => {
    expect(plan({}, { [id]: { ...wanted[id], status: 'active' } }).writes[0].data).toEqual({ status: 'cancelled', pmsGone: true });
  });
  it('leaves off the eZee row of the same stay, not a short one, and brings it back', () => {
    const out = plan(wanted, { 900: ezee, 901: { ...ezee, reservationNo: '901', nights: 2 } });
    expect(out.count.replaced).toBe(1);
    expect(out.writes.map(w => w.id)).not.toContain('901');
    const back = plan({}, { 900: { ...ezee, status: 'cancelled', pmsReplaced: true, pmsReplacedHash: 'h1' } });
    expect(back.writes[0].data).toEqual({ status: 'active' });
  });
});
