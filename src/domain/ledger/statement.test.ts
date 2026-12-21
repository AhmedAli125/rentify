import { money } from '../money';
import type { Charge, Lease } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { deriveLedger } from './ledger';
import { deriveStatement } from './statement';
import type { Payment } from './types';

const lease = { id: 'l1', advanceAgreed: money(60000), startDate: pakistanDate('2026-01-01'), endDate: pakistanDate('2026-03-31') } as Lease;
const charge = (month: string, amount: number, kind: Charge['kind'] = 'rent', id = `l1_${month}`, deleted = false): Charge =>
  ({ id, leaseId: 'l1', month, kind, proposedAmount: money(amount), amount: money(amount), deleted }) as Charge;
const pay = (id: string, amount: number, chargeId: string | null, date: string, extra: Partial<Payment> = {}): Payment =>
  ({
    id, leaseId: 'l1', target: chargeId ? 'charge' : 'advance', chargeId, amount: money(amount),
    method: 'cash', dateReceived: pakistanDate(date), note: '', recordedBy: 'u1', deleted: false, ...extra,
  }) as Payment;
const asOf = pakistanDate('2026-04-20');

describe('deriveStatement', () => {
  it('lists charges and payments in date order with a running balance (charges before payments on a day)', () => {
    const charges = [charge('2026-02', 32000), charge('2026-01', 30000), charge('2026-02', 1500, 'repair', 'l1_repair-a')];
    const payments = [pay('p2', 20000, 'l1_2026-01', '2026-02-01'), pay('p1', 10000, 'l1_2026-01', '2026-01-10')];
    const s = deriveStatement(lease, charges, payments, asOf);
    expect(s.entries.map((e) => [e.kind, e.id, e.date, e.balance])).toEqual([
      ['charge', 'l1_2026-01', '2026-01-01', 30000],
      ['payment', 'p1', '2026-01-10', 20000],
      ['charge', 'l1_2026-02', '2026-02-01', 52000],
      ['charge', 'l1_repair-a', '2026-02-01', 53500],
      ['payment', 'p2', '2026-02-01', 33500],
    ]);
    expect(s.balance).toBe(33500);
  });

  it('distinguishes categories and keeps old rent for months before an increase', () => {
    const charges = [charge('2026-01', 30000), charge('2026-02', 35000), charge('2026-02', 800, 'late-fee', 'l1_late-fee-a')];
    const s = deriveStatement(lease, charges, [], asOf);
    expect(s.entries.map((e) => (e.kind === 'charge' ? [e.category, e.amount] : null))).toEqual([['rent', 30000], ['rent', 35000], ['late-fee', 800]]);
  });

  it('shows method, date received, recorder, note on payments; including after the lease ended', () => {
    const p = pay('p1', 5000, 'l1_2026-03', '2026-04-10', { method: 'jazzcash', recordedBy: 'u9', note: 'late' });
    const s = deriveStatement(lease, [charge('2026-03', 30000)], [p], asOf);
    expect(s.entries[1]).toMatchObject({ kind: 'payment', method: 'jazzcash', date: '2026-04-10', recordedBy: 'u9', note: 'late', amount: 5000 });
  });

  it('shows an advance adjustment against a charge with no method, so the balance still matches the ledger', () => {
    const charges = [charge('2026-01', 30000)];
    const payments = [pay('adj', 30000, 'l1_2026-01', '2026-01-20', { source: 'advance', method: null })];
    const s = deriveStatement(lease, charges, payments, asOf);
    expect(s.entries[1]).toMatchObject({ kind: 'payment', method: null, amount: 30000, balance: 0 });
  });

  it('leaves out the advance, soft-deleted records, other leases and charges not begun', () => {
    const charges = [charge('2026-01', 30000), charge('2026-02', 30000, 'rent', 'l1_2026-02', true), charge('2026-09', 30000)];
    const payments = [
      pay('adv', 60000, null, '2026-01-02'),
      pay('gone', 100, 'l1_2026-01', '2026-01-03', { deleted: true }),
      pay('other', 100, 'x', '2026-01-03', { leaseId: 'l2' }),
    ];
    const s = deriveStatement(lease, charges, payments, pakistanDate('2026-04-20'));
    expect(s.entries.map((e) => e.id)).toEqual(['l1_2026-01']);
  });

  it('final balance agrees with the ledger: remaining minus credit', () => {
    const charges = [charge('2026-01', 30000), charge('2026-02', 30000)];
    const payments = [pay('p1', 45000, 'l1_2026-01', '2026-01-05')];
    const l = deriveLedger(lease, charges, payments, asOf);
    expect(deriveStatement(lease, charges, payments, asOf).balance).toBe(l.remaining - l.credit);
  });
});
