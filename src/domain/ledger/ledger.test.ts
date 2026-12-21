import { money } from '../money';
import type { Charge, Lease } from '../portfolio';
import { fixedClock, pakistanDate } from '../../platform/clock';
import { deriveLedger } from './ledger';
import type { Payment } from './types';

const lease = { id: 'l1', advanceAgreed: money(60000), startDate: pakistanDate('2026-01-01') } as Lease;
const charge = (month: string, amount: number, deleted = false): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted }) as Charge;
const pay = (amount: number, chargeId: string | null, extra: Partial<Payment> = {}): Payment =>
  ({
    id: `p${Math.random()}`, leaseId: 'l1', target: chargeId ? 'charge' : 'advance', chargeId, amount: money(amount),
    method: 'cash', dateReceived: pakistanDate('2026-01-05'), note: '', recordedBy: 'u', deleted: false, ...extra,
  }) as Payment;

type Case = {
  name: string; charges: Charge[]; payments: Payment[]; asOf: string;
  expect: { charged: number; paid: number; remaining: number; arrears: number; credit: number; advanceReceived?: number; status?: string };
};

const cases: Case[] = [
  { name: 'nothing charged yet', charges: [], payments: [], asOf: '2026-01-01', expect: { charged: 0, paid: 0, remaining: 0, arrears: 0, credit: 0, status: 'settled' } },
  { name: 'charge unpaid inside the rent window is unpaid but not yet arrears', charges: [charge('2026-01', 30000)], payments: [], asOf: '2026-01-15', expect: { charged: 30000, paid: 0, remaining: 30000, arrears: 0, credit: 0, status: 'unpaid' } },
  { name: 'unpaid on the 16th becomes arrears', charges: [charge('2026-01', 30000)], payments: [], asOf: '2026-01-16', expect: { charged: 30000, paid: 0, remaining: 30000, arrears: 30000, credit: 0, status: 'arrears' } },
  { name: 'a partial payment leaves the rest remaining', charges: [charge('2026-01', 30000)], payments: [pay(12000, 'l1_2026-01')], asOf: '2026-01-10', expect: { charged: 30000, paid: 12000, remaining: 18000, arrears: 0, credit: 0, status: 'unpaid' } },
  { name: 'partial payment after the window: only the unpaid part is arrears', charges: [charge('2026-01', 30000)], payments: [pay(12000, 'l1_2026-01')], asOf: '2026-01-20', expect: { charged: 30000, paid: 12000, remaining: 18000, arrears: 18000, credit: 0, status: 'arrears' } },
  { name: 'full payment settles', charges: [charge('2026-01', 30000)], payments: [pay(10000, 'l1_2026-01'), pay(20000, 'l1_2026-01')], asOf: '2026-01-20', expect: { charged: 30000, paid: 30000, remaining: 0, arrears: 0, credit: 0, status: 'settled' } },
  { name: 'arrears carry forward across months', charges: [charge('2026-01', 30000), charge('2026-02', 30000)], payments: [pay(10000, 'l1_2026-01')], asOf: '2026-02-03', expect: { charged: 60000, paid: 10000, remaining: 50000, arrears: 20000, credit: 0, status: 'arrears' } },
  { name: 'overpayment becomes credit', charges: [charge('2026-01', 30000)], payments: [pay(35000, 'l1_2026-01')], asOf: '2026-01-20', expect: { charged: 30000, paid: 35000, remaining: 0, arrears: 0, credit: 5000, status: 'settled' } },
  { name: 'credit applies to the next charge', charges: [charge('2026-01', 30000), charge('2026-02', 30000)], payments: [pay(35000, 'l1_2026-01')], asOf: '2026-02-20', expect: { charged: 60000, paid: 35000, remaining: 25000, arrears: 25000, credit: 0 } },
  { name: 'a charge not yet begun is not charged to date', charges: [charge('2026-01', 30000), charge('2026-02', 30000)], payments: [], asOf: '2026-01-31', expect: { charged: 30000, paid: 0, remaining: 30000, arrears: 30000, credit: 0 } },
  { name: 'deleted payments and deleted charges count for nothing', charges: [charge('2026-01', 30000), charge('2026-02', 99999, true)], payments: [pay(30000, 'l1_2026-01', { deleted: true })], asOf: '2026-02-20', expect: { charged: 30000, paid: 0, remaining: 30000, arrears: 30000, credit: 0 } },
  { name: 'the advance never enters the ledger', charges: [charge('2026-01', 30000)], payments: [pay(60000, null)], asOf: '2026-01-20', expect: { charged: 30000, paid: 0, remaining: 30000, arrears: 30000, credit: 0, advanceReceived: 60000 } },
  { name: 'a part-paid advance is visible beside the agreed figure', charges: [], payments: [pay(20000, null), pay(10000, null, { deleted: true })], asOf: '2026-01-02', expect: { charged: 0, paid: 0, remaining: 0, arrears: 0, credit: 0, advanceReceived: 20000 } },
  { name: "a payment on a deleted charge is money received: it is credit, not lost", charges: [charge('2026-01', 30000, true)], payments: [pay(5000, 'l1_2026-01')], asOf: '2026-01-20', expect: { charged: 0, paid: 5000, remaining: 0, arrears: 0, credit: 5000 } },
];

describe('deriveLedger with manual charges', () => {
  const repair = { id: 'l1_repair-a', leaseId: 'l1', month: '2026-01', kind: 'repair', proposedAmount: money(4000), amount: money(4000), deleted: false } as Charge;
  it('a repair is partly payable and falls into arrears after the window, exactly as rent does', () => {
    const view = deriveLedger(lease, [repair], [pay(1500, 'l1_repair-a')], pakistanDate('2026-02-03'));
    expect(view).toMatchObject({ chargedToDate: 4000, paidToDate: 1500, remaining: 2500, arrears: 2500, collection: 'arrears' });
  });
  it('a deleted manual charge counts for nothing', () => {
    expect(deriveLedger(lease, [{ ...repair, deleted: true }], [], pakistanDate('2026-02-03')).remaining).toBe(0);
  });
});

describe('deriveLedger', () => {
  it.each(cases)('$name', ({ charges, payments, asOf, expect: e }) => {
    const view = deriveLedger(lease, charges, payments, pakistanDate(asOf));
    expect({ charged: view.chargedToDate, paid: view.paidToDate, remaining: view.remaining, arrears: view.arrears, credit: view.credit }).toEqual({
      charged: e.charged, paid: e.paid, remaining: e.remaining, arrears: e.arrears, credit: e.credit,
    });
    if (e.advanceReceived !== undefined) expect(view.advanceReceived).toBe(e.advanceReceived);
    if (e.status) expect(view.status).toBe(e.status);
    expect(view.advanceAgreed).toBe(60000);
  });

  it('statement lines show each charge with what was paid against it, oldest first', () => {
    const view = deriveLedger(lease, [charge('2026-02', 30000), charge('2026-01', 30000)], [pay(40000, 'l1_2026-01')], pakistanDate('2026-02-20'));
    expect(view.lines.map((l) => [l.chargeId, l.charged, l.paid, l.unpaid])).toEqual([
      ['l1_2026-01', 30000, 30000, 0],
      ['l1_2026-02', 30000, 10000, 20000],
    ]);
  });

  it('ignores charges and payments belonging to other leases', () => {
    const other = { ...charge('2026-01', 5000), leaseId: 'l2' } as Charge;
    const view = deriveLedger(lease, [other], [pay(1, 'l2_2026-01', { leaseId: 'l2' })], pakistanDate('2026-01-20'));
    expect(view.chargedToDate).toBe(0);
    expect(view.paidToDate).toBe(0);
  });
});

// Ticket 07: the collection state at any date. The date comes from the fixed clock, not the wall.
describe('collection state', () => {
  const stateOn = (clockDate: string, charges: Charge[], payments: Payment[]) =>
    deriveLedger(lease, charges, payments, fixedClock(clockDate).today()).collection;
  const jan = [charge('2026-01', 30000)];

  it.each([
    ['1st, nothing paid', '2026-01-01', [], 'in-window'],
    ['the 15th, nothing paid: window still open', '2026-01-15', [], 'in-window'],
    ['the 16th, nothing paid: arrears, no grace', '2026-01-16', [], 'arrears'],
    ['part paid inside the window', '2026-01-10', [pay(12000, 'l1_2026-01')], 'partly-paid'],
    ['part paid on the 15th', '2026-01-15', [pay(12000, 'l1_2026-01')], 'partly-paid'],
    ['part paid on the 16th: remainder is arrears', '2026-01-16', [pay(12000, 'l1_2026-01')], 'arrears'],
    ['fully paid inside the window', '2026-01-03', [pay(30000, 'l1_2026-01')], 'settled'],
    ['fully paid late clears arrears', '2026-01-20', [pay(30000, 'l1_2026-01')], 'settled'],
    ['nothing charged', '2026-01-01', [], 'in-window'],
  ] as const)('%s', (_n, date, payments, expected) => {
    const charges = _n === 'nothing charged' ? [] : jan;
    const want = _n === 'nothing charged' ? 'settled' : expected;
    expect(stateOn(date, charges, [...payments])).toBe(want);
  });

  it('the advance does not change the collection state', () => {
    expect(stateOn('2026-01-20', jan, [pay(60000, null)])).toBe('arrears');
  });

  it('several months of arrears accumulate and one payment does not skip the oldest', () => {
    const charges = [charge('2026-01', 30000), charge('2026-02', 30000), charge('2026-03', 30000)];
    const view = deriveLedger(lease, charges, [pay(10000, 'l1_2026-02')], fixedClock('2026-03-20').today());
    expect(view.arrears).toBe(80000);
    expect(view.lines.map((l) => l.unpaid)).toEqual([30000, 20000, 30000]);
  });

  it('credit is allocated to the oldest unpaid charge first, deterministically', () => {
    const charges = [charge('2026-01', 30000), charge('2026-02', 30000), charge('2026-03', 30000)];
    const view = deriveLedger(lease, charges, [pay(50000, 'l1_2026-01')], fixedClock('2026-03-02').today());
    expect(view.lines.map((l) => l.unpaid)).toEqual([0, 10000, 30000]);
    expect(view.credit).toBe(0);
  });
});
