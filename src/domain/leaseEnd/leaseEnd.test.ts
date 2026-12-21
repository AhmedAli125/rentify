import { money } from '../money';
import { emptyPortfolio, type Charge, type Lease, type Payment, type Portfolio } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { planEnd } from './leaseEnd';

const d = pakistanDate;
const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1', tenantId: 't', unitIds: ['u'], startDate: d('2026-01-01'), endDate: null,
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }], advanceAgreed: money(60000), deleted: false, ...over,
});
const charge = (month: string, over: Partial<Charge> = {}): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(30000), amount: money(30000), deleted: false, ...over });
const pay = (month: string, amount: number): Payment =>
  ({ id: `p${month}`, leaseId: 'l1', target: 'charge', chargeId: `l1_${month}`, amount: money(amount), method: 'cash', dateReceived: d('2026-01-05'), note: '', recordedBy: 'u', deleted: false });
const world = (l: Lease, charges: Charge[], payments: Payment[] = []): Portfolio => ({ ...emptyPortfolio, leases: [l], charges, payments });

describe('planEnd', () => {
  it('proposes the final month prorated by days, leaving a typed figure alone', () => {
    const p = world(lease(), [charge('2026-01'), charge('2026-02', { amount: money(25000) })]);
    const plan = planEnd(p, p.leases[0], d('2026-02-14'), d('2026-02-20'));
    // 14 of 28 days
    expect(plan.finalCharge).toEqual({ id: 'l1_2026-02', proposedAmount: 15000 });
  });

  it('has no final-charge change when that month has no charge yet (generation will prorate it)', () => {
    const p = world(lease(), [charge('2026-01')]);
    expect(planEnd(p, p.leases[0], d('2026-03-10'), d('2026-02-20')).finalCharge).toBeNull();
  });

  it('withdraws rent charges for months after the move-out month, as soft-deletes', () => {
    const p = world(lease(), [charge('2026-01'), charge('2026-02'), charge('2026-03')]);
    const plan = planEnd(p, p.leases[0], d('2026-01-31'), d('2026-03-05'));
    expect(plan.withdrawn).toEqual(['l1_2026-02', 'l1_2026-03']);
  });

  it('never withdraws repairs, late fees or already-deleted charges', () => {
    const p = world(lease(), [charge('2026-01'), charge('2026-02', { id: 'l1_repair-x', kind: 'repair' }), charge('2026-03', { deleted: true })]);
    expect(planEnd(p, p.leases[0], d('2026-01-31'), d('2026-03-05')).withdrawn).toEqual([]);
  });

  it('names the arrears still owed once the lease has ended', () => {
    const p = world(lease(), [charge('2026-01'), charge('2026-02')], [pay('2026-01', 30000), pay('2026-02', 10000)]);
    const plan = planEnd(p, p.leases[0], d('2026-02-28'), d('2026-02-28'));
    expect(plan.arrears).toBe(20000);
  });

  it('owes nothing when the tenant is paid up, and counts only the prorated final month', () => {
    const p = world(lease(), [charge('2026-01'), charge('2026-02')], [pay('2026-01', 30000), pay('2026-02', 15000)]);
    expect(planEnd(p, p.leases[0], d('2026-02-14'), d('2026-02-14')).arrears).toBe(0);
  });

  it('a typed final-month amount is what is owed, not the proposal', () => {
    const p = world(lease(), [charge('2026-01', { amount: money(30000) }), charge('2026-02', { amount: money(28000) })], [pay('2026-01', 30000)]);
    expect(planEnd(p, p.leases[0], d('2026-02-14'), d('2026-02-14')).arrears).toBe(28000);
  });
});
