import { money } from '../money';
import type { Charge, Lease, Payment } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { allocateDrawdown, deriveSettlement } from './settlement';

const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: pakistanDate('2026-03-31'),
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(1000) }], advanceAgreed: money(5000), deleted: false, ...over,
});
const charge = (month: string, amount = 1000): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted: false });
const pay = (id: string, over: Partial<Payment>): Payment => ({
  id, leaseId: 'l1', target: 'advance', chargeId: null, amount: money(0), method: 'cash', dateReceived: pakistanDate('2026-01-02'), note: '', recordedBy: 'u', deleted: false, ...over,
});
const advance = (amount: number) => pay('adv', { amount: money(amount) });
const cashOn = (month: string, amount: number) => pay(`c${month}`, { target: 'charge', chargeId: `l1_${month}`, amount: money(amount) });
const drawn = (month: string, amount: number) => pay(`d${month}`, { target: 'charge', source: 'advance', chargeId: `l1_${month}`, amount: money(amount), method: null });
const settleDay = pakistanDate('2026-04-10');
const ded = (description: string, amount: number) => ({ description, amount: money(amount) });

describe('deriveSettlement', () => {
  it('advance exceeds what is owed: the rest is handed back', () => {
    const s = deriveSettlement(lease(), [charge('2026-03')], [advance(5000)], [ded('Broken door', 1500)], settleDay);
    expect(s).toMatchObject({ advanceHeld: 5000, arrears: 1000, deductionsTotal: 1500, owed: 2500, appliedFromAdvance: 2500, net: 2500, refund: 2500, tenantOwes: 0, forfeited: 0 });
  });

  it('what is owed exceeds the advance: the tenant is asked for the difference', () => {
    const s = deriveSettlement(lease(), [charge('2026-02'), charge('2026-03')], [advance(1500)], [ded('Paint', 2000)], settleDay);
    expect(s).toMatchObject({ advanceHeld: 1500, owed: 4000, appliedFromAdvance: 1500, net: -2500, refund: 0, tenantOwes: 2500 });
  });

  it('an advance already partly adjusted mid-lease: only what remains is held', () => {
    const s = deriveSettlement(lease(), [charge('2026-02'), charge('2026-03')], [advance(5000), drawn('2026-02', 1000)], [ded('Cleaning', 500)], settleDay);
    expect(s).toMatchObject({ advanceHeld: 4000, arrears: 1000, owed: 1500, net: 2500, refund: 2500 });
  });

  it('rent paid in cash is not owed; only unpaid rent counts', () => {
    const s = deriveSettlement(lease(), [charge('2026-02'), charge('2026-03')], [advance(5000), cashOn('2026-02', 1000)], [], settleDay);
    expect(s.arrears).toBe(1000);
  });

  it('a non-refundable advance is kept: it still meets what is owed, but no refund arises', () => {
    const s = deriveSettlement(lease({ advanceNonRefundable: true }), [charge('2026-03')], [advance(5000)], [ded('Door', 500)], settleDay);
    expect(s).toMatchObject({ nonRefundable: true, owed: 1500, appliedFromAdvance: 1500, net: 3500, refund: 0, forfeited: 3500, tenantOwes: 0 });
  });

  it('a non-refundable advance that falls short still leaves the tenant owing', () => {
    const s = deriveSettlement(lease({ advanceNonRefundable: true }), [charge('2026-03')], [advance(500)], [], settleDay);
    expect(s).toMatchObject({ refund: 0, tenantOwes: 500 });
  });

  it('never counts the advance as rent or income', () => {
    const s = deriveSettlement(lease(), [], [advance(5000)], [], settleDay);
    expect(s).toMatchObject({ arrears: 0, owed: 0, refund: 5000 });
  });
});

describe('allocateDrawdown', () => {
  it('covers targets in order until the advance runs out', () => {
    expect(allocateDrawdown(money(1500), [{ id: 'a', unpaid: money(1000) }, { id: 'b', unpaid: money(1000) }, { id: 'c', unpaid: money(1000) }]))
      .toEqual([{ id: 'a', amount: 1000 }, { id: 'b', amount: 500 }]);
  });
  it('skips nothing-owed targets', () => {
    expect(allocateDrawdown(money(900), [{ id: 'a', unpaid: money(0) }, { id: 'b', unpaid: money(300) }])).toEqual([{ id: 'b', amount: 300 }]);
  });
});
