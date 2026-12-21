import { money } from '../money';
import { deriveLedger } from '../ledger';
import type { Charge, Lease, Payment } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { deriveAdvance } from './advance';

const lease = (over: Partial<Lease> = {}) => ({ id: 'l1', advanceAgreed: money(90000), startDate: pakistanDate('2026-01-01'), ...over }) as Lease;
const pay = (amount: number, over: Partial<Payment> = {}): Payment =>
  ({
    id: `p${amount}`, leaseId: 'l1', target: 'advance', chargeId: null, amount: money(amount), method: 'cash',
    dateReceived: pakistanDate('2026-01-05'), note: '', recordedBy: 'u', deleted: false, ...over,
  }) as Payment;
const charge = (month: string, amount: number): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted: false }) as Charge;

describe('deriveAdvance', () => {
  it('shows agreed and received separately when part-paid', () => {
    const v = deriveAdvance(lease(), [pay(60000)]);
    expect([v.agreed, v.received, v.outstanding, v.held]).toEqual([90000, 60000, 30000, 60000]);
  });

  it('is received in any number of instalments, with a running balance in date order', () => {
    const v = deriveAdvance(lease(), [
      pay(10000, { id: 'c', dateReceived: pakistanDate('2026-03-01') }),
      pay(30000, { id: 'a', dateReceived: pakistanDate('2026-01-05') }),
      pay(20000, { id: 'b', dateReceived: pakistanDate('2026-02-01') }),
    ]);
    expect(v.receipts.map((r) => [r.paymentId, r.amount, r.runningTotal])).toEqual([['a', 30000, 30000], ['b', 20000, 50000], ['c', 10000, 60000]]);
    expect(v.received).toBe(60000);
  });

  it('ignores deleted payments, other leases and rent payments', () => {
    const v = deriveAdvance(lease(), [
      pay(20000), pay(5000, { deleted: true }), pay(7000, { leaseId: 'other' }),
      pay(9000, { target: 'charge', chargeId: 'l1_2026-01' }),
    ]);
    expect([v.received, v.receipts.length]).toEqual([20000, 1]);
  });

  it('outstanding is never negative when more than agreed is received', () => {
    const v = deriveAdvance(lease(), [pay(100000)]);
    expect([v.received, v.outstanding]).toEqual([100000, 0]);
  });

  it('carries the non-refundable flag; absent means refundable', () => {
    expect(deriveAdvance(lease(), []).nonRefundable).toBe(false);
    expect(deriveAdvance(lease({ advanceNonRefundable: true }), []).nonRefundable).toBe(true);
  });
});

describe('the advance never alters the ledger', () => {
  const charges = [charge('2026-01', 30000), charge('2026-02', 30000)];
  const rent = [pay(10000, { target: 'charge', chargeId: 'l1_2026-01' })];
  const asOf = pakistanDate('2026-02-20');

  it.each([0, 1, 30000, 90000, 500000])('advance payments of %i leave arrears, remaining, credit and statement unchanged', (amount) => {
    const without = deriveLedger(lease(), charges, rent, asOf);
    const withAdvance = deriveLedger(lease(), charges, [...rent, ...(amount ? [pay(amount)] : [])], asOf);
    expect(withAdvance.arrears).toBe(without.arrears);
    expect(withAdvance.remaining).toBe(without.remaining);
    expect(withAdvance.credit).toBe(without.credit);
    expect(withAdvance.paidToDate).toBe(without.paidToDate);
    expect(withAdvance.chargedToDate).toBe(without.chargedToDate);
    expect(withAdvance.lines).toEqual(without.lines);
  });

  it('the non-refundable flag changes no ledger or advance figure', () => {
    const a = deriveLedger(lease(), charges, [...rent, pay(50000)], asOf);
    const b = deriveLedger(lease({ advanceNonRefundable: true }), charges, [...rent, pay(50000)], asOf);
    expect(b).toEqual(a);
    const x = deriveAdvance(lease(), [pay(50000)]);
    const y = deriveAdvance(lease({ advanceNonRefundable: true }), [pay(50000)]);
    expect({ ...y, nonRefundable: false }).toEqual(x);
  });

  describe('adjustments (ticket 13)', () => {
    const adj = (amount: number, chargeId: string, over: Partial<Payment> = {}) =>
      pay(amount, { id: `adj${amount}${chargeId}`, target: 'charge', source: 'advance', chargeId, method: null, ...over });

    it('a partial adjustment draws held down and is listed apart from receipts', () => {
      const v = deriveAdvance(lease(), [pay(90000), adj(30000, 'l1_2026-01')]);
      expect([v.received, v.adjusted, v.held]).toEqual([90000, 30000, 60000]);
      expect(v.receipts).toHaveLength(1);
      expect(v.adjustments.map((a) => [a.chargeId, a.amount])).toEqual([['l1_2026-01', 30000]]);
    });

    it('exhausting the advance leaves nothing held', () => {
      const v = deriveAdvance(lease(), [pay(90000), adj(60000, 'l1_2026-01'), adj(30000, 'l1_2026-02')]);
      expect([v.adjusted, v.held]).toEqual([90000, 0]);
    });

    it('a deleted adjustment gives the advance back', () => {
      const v = deriveAdvance(lease(), [pay(90000), adj(30000, 'l1_2026-01', { deleted: true })]);
      expect([v.adjusted, v.held]).toEqual([0, 90000]);
    });

    it('the adjustment settles its charge in the ledger but is not cash, and received is unchanged', () => {
      const payments = [pay(90000), adj(30000, 'l1_2026-01')];
      const l = deriveLedger(lease(), [charge('2026-01', 30000)], payments, pakistanDate('2026-01-20'));
      expect([l.remaining, l.arrears, l.paidToDate, l.adjustedToDate, l.advanceReceived]).toEqual([0, 0, 0, 30000, 90000]);
      expect(l.lines[0]).toMatchObject({ paid: 30000, unpaid: 0, adjusted: 30000 });
    });
  });
});
