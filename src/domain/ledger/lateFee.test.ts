import { money } from '../money';
import type { Charge, Lease } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { lateFeeOffer } from './lateFee';
import type { Payment } from './types';

const lease = { id: 'l1', advanceAgreed: money(0), startDate: pakistanDate('2026-01-01') } as Lease;
const rent = (month: string): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(30000), amount: money(30000), deleted: false }) as Charge;
const fee = (month: string, deleted = false): Charge =>
  ({ id: `l1_late-fee-x`, leaseId: 'l1', month, kind: 'late-fee', proposedAmount: money(500), amount: money(500), deleted }) as Charge;
const asOf = (d: string) => pakistanDate(d);

describe('lateFeeOffer (offer only; a fee is never applied by the app)', () => {
  it('is offered once the lease is in arrears', () => {
    expect(lateFeeOffer(lease, [rent('2026-01')], [], asOf('2026-01-16'))).toBe(true);
  });
  it('is not offered inside the rent window or when settled', () => {
    expect(lateFeeOffer(lease, [rent('2026-01')], [], asOf('2026-01-15'))).toBe(false);
    const paid = { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: money(30000), deleted: false } as Payment;
    expect(lateFeeOffer(lease, [rent('2026-01')], [paid], asOf('2026-01-20'))).toBe(false);
  });
  it('is not offered again for a month that already has a live late fee, but is if that fee was deleted', () => {
    expect(lateFeeOffer(lease, [rent('2026-01'), fee('2026-01')], [], asOf('2026-01-20'))).toBe(false);
    expect(lateFeeOffer(lease, [rent('2026-01'), fee('2026-01', true)], [], asOf('2026-01-20'))).toBe(true);
  });
});
