import { money } from '../money';
import { pakistanDate } from '../../platform/clock';
import type { Lease } from '../portfolio';
import { expectedCharges, missingCharges } from './rentSchedule';

const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1',
  tenantId: 't1',
  unitIds: ['u1'],
  startDate: pakistanDate('2026-01-01'),
  endDate: null,
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }],
  advanceAgreed: money(0),
  deleted: false,
  ...over,
});

describe('expectedCharges', () => {
  it('gives one full charge per month from the start month through the given month, with deterministic ids', () => {
    const charges = expectedCharges(lease(), '2026-03');
    expect(charges.map((c) => c.id)).toEqual(['l1_2026-01', 'l1_2026-02', 'l1_2026-03']);
    expect(charges.map((c) => c.proposedAmount)).toEqual([30000, 30000, 30000]);
    expect(charges[0]).toMatchObject({ leaseId: 'l1', month: '2026-01' });
  });

  it('prorates a mid-month start by days remaining, inclusive of the start day', () => {
    // 22 of 31 days in January: 30000 * 22 / 31 = 21290.32
    const charges = expectedCharges(lease({ startDate: pakistanDate('2026-01-10') }), '2026-02');
    expect(charges.map((c) => c.proposedAmount)).toEqual([21290, 30000]);
  });

  it('prorates by the actual length of the month (leap February)', () => {
    // 15 of 29 days: 29000 * 15 / 29 = 15000
    const l = lease({
      startDate: pakistanDate('2028-02-15'),
      rentPeriods: [{ effectiveFrom: '2028-02', amount: money(29000) }],
    });
    expect(expectedCharges(l, '2028-02')[0].proposedAmount).toBe(15000);
  });

  it('does not prorate a start on the 1st', () => {
    expect(expectedCharges(lease({ startDate: pakistanDate('2026-02-01') }), '2026-02')[0].proposedAmount).toBe(30000);
  });

  it('uses the rent period in effect for each month, never rewriting earlier months', () => {
    const l = lease({
      rentPeriods: [
        { effectiveFrom: '2026-01', amount: money(30000) },
        { effectiveFrom: '2026-03', amount: money(33000) },
      ],
    });
    expect(expectedCharges(l, '2026-04').map((c) => c.proposedAmount)).toEqual([30000, 30000, 33000, 33000]);
  });

  it('picks the latest effective month even when periods arrived out of order (offline devices)', () => {
    const l = lease({ rentPeriods: [
      { effectiveFrom: '2026-01', amount: money(30000) },
      { effectiveFrom: '2026-06', amount: money(36000) },
      { effectiveFrom: '2026-04', amount: money(33000) },
    ] });
    expect(expectedCharges(l, '2026-07').map((c) => c.proposedAmount)).toEqual([30000, 30000, 30000, 33000, 33000, 36000, 36000]);
  });

  it('is empty before the lease starts', () => {
    expect(expectedCharges(lease({ startDate: pakistanDate('2026-05-01') }), '2026-04')).toEqual([]);
  });

  it('stops at the month the lease ended', () => {
    const l = lease({ endDate: pakistanDate('2026-02-20') });
    expect(expectedCharges(l, '2026-06').map((c) => c.month)).toEqual(['2026-01', '2026-02']);
  });

  it('prorates the final month by days up to and including the end date', () => {
    // 20 of 28 days in February 2026: 30000 * 20 / 28 = 21428.57
    const l = lease({ endDate: pakistanDate('2026-02-20') });
    expect(expectedCharges(l, '2026-06').map((c) => c.proposedAmount)).toEqual([30000, 21429]);
  });

  it('charges the full final month when the lease ends on the last day of it', () => {
    const l = lease({ endDate: pakistanDate('2026-02-28') });
    expect(expectedCharges(l, '2026-06').map((c) => c.proposedAmount)).toEqual([30000, 30000]);
  });

  it('prorates a lease that starts and ends in the same month by the days it ran', () => {
    // 11 of 31 days (10th to 20th inclusive): 31000 * 11 / 31 = 11000
    const l = lease({ startDate: pakistanDate('2026-01-10'), endDate: pakistanDate('2026-01-20'), rentPeriods: [{ effectiveFrom: '2026-01', amount: money(31000) }] });
    expect(expectedCharges(l, '2026-06').map((c) => c.proposedAmount)).toEqual([11000]);
  });
});

describe('missingCharges', () => {
  const portfolio = (leases: Lease[], charges: Array<{ id: string }> = []) => ({ leases, charges });
  const today = pakistanDate('2026-02-01');

  it('is every expected charge when none exist, including a month with no active lease producing nothing', () => {
    const p = portfolio([lease({ id: 'a' }), lease({ id: 'b', startDate: pakistanDate('2026-03-01') })]);
    expect(missingCharges(p, today).map((c) => c.id)).toEqual(['a_2026-01', 'a_2026-02']);
  });

  it('generating twice yields nothing new: existing ids, even soft-deleted ones, are not regenerated', () => {
    const p = portfolio([lease()], [{ id: 'l1_2026-01' }, { id: 'l1_2026-02' }]);
    expect(missingCharges(p, today)).toEqual([]);
  });

  it('fills only the gap', () => {
    const p = portfolio([lease()], [{ id: 'l1_2026-01' }]);
    expect(missingCharges(p, today).map((c) => c.id)).toEqual(['l1_2026-02']);
  });

  it('skips deleted leases', () => {
    expect(missingCharges(portfolio([lease({ deleted: true })]), today)).toEqual([]);
  });

  it('advances with the clock: the 1st of the next month brings a new charge', () => {
    const p = portfolio([lease()], [{ id: 'l1_2026-01' }, { id: 'l1_2026-02' }]);
    expect(missingCharges(p, pakistanDate('2026-02-28'))).toEqual([]);
    expect(missingCharges(p, pakistanDate('2026-03-01')).map((c) => c.id)).toEqual(['l1_2026-03']);
  });
});
