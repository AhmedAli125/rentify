// Rent schedule (ADR-0002): a month's rent charge is fully determined by the lease's rent periods
// and the calendar month. Pure: the date comes in as an argument.
import type { PakistanDate } from '../../platform/clock';
import { prorate, type Money } from '../money';
import { monthOf, type Charge, type Lease, type Month, type Payment, type Portfolio } from '../portfolio';

export type ExpectedCharge = { id: string; leaseId: string; month: Month; proposedAmount: Money };

export const chargeId = (leaseId: string, month: Month) => `${leaseId}_${month}`;

function nextMonth(month: Month): Month {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function daysInMonth(month: Month): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // day 0 of the next month; pure calendar arithmetic
}

// The rent period in effect for a month: the one with the latest effective month that has begun.
// Periods from two offline devices can arrive in any order, so order is not trusted; on a tie the
// later-appended period wins, which every device agrees on.
function rentFor(lease: Lease, month: Month): Money {
  let best = lease.rentPeriods[0];
  for (const p of lease.rentPeriods) {
    if (p.effectiveFrom <= month && (best.effectiveFrom > month || p.effectiveFrom >= best.effectiveFrom)) best = p;
  }
  return best.amount;
}

/** One charge per month from the lease's start month through `through` (or the month it ended). */
export function expectedCharges(lease: Lease, through: Month): ExpectedCharge[] {
  const first = monthOf(lease.startDate);
  const last = lease.endDate && monthOf(lease.endDate) < through ? monthOf(lease.endDate) : through;
  const out: ExpectedCharge[] = [];
  for (let month = first; month <= last; month = nextMonth(month)) {
    let amount = rentFor(lease, month);
    // The days the lease actually ran in this month, inclusive of both the start and end days.
    const days = daysInMonth(month);
    const from = month === first ? Number(lease.startDate.slice(8, 10)) : 1;
    const to = lease.endDate && monthOf(lease.endDate) === month ? Number(lease.endDate.slice(8, 10)) : days;
    if (from > 1 || to < days) amount = prorate(amount, to - from + 1, days);
    out.push({ id: chargeId(lease.id, month), leaseId: lease.id, month, proposedAmount: amount });
  }
  return out;
}

/** Charges due as of `today` that the portfolio does not hold yet (soft-deleted ones count as held). */
export function missingCharges(
  portfolio: Pick<Portfolio, 'leases'> & { charges: Array<{ id: string }> },
  today: PakistanDate,
): ExpectedCharge[] {
  const held = new Set(portfolio.charges.map((c) => c.id));
  return portfolio.leases
    .filter((l) => !l.deleted)
    .flatMap((l) => expectedCharges(l, monthOf(today)))
    .filter((c) => !held.has(c.id));
}

export type Reproposals = {
  /** Existing rent charges whose proposal moves to the new schedule's figure. */
  revised: Array<{ id: string; month: Month; proposedAmount: Money }>;
  /** Existing rent charges left as they stand: a typed amount, or money already put against them. */
  kept: Month[];
};

/**
 * After rent is raised from `from`, what happens to the charges that already exist for `from` onward
 * (SPEC: the increase applies going forward). A charge is re-proposed at the new schedule's figure
 * unless the landlord typed over it or a payment already sits against it: those are history, so they
 * are kept and reported for the landlord to adjust by hand. Earlier months are never touched.
 */
export function reproposeFrom(raised: Lease, from: Month, charges: Charge[], payments: Payment[]): Reproposals {
  const existing = charges.filter((c) => c.leaseId === raised.id && c.kind === 'rent' && !c.deleted && c.month >= from);
  const through = existing.reduce((m, c) => (c.month > m ? c.month : m), from);
  const proposals = new Map(expectedCharges(raised, through).map((c) => [c.id, c.proposedAmount]));
  const out: Reproposals = { revised: [], kept: [] };
  for (const c of [...existing].sort((a, b) => (a.month < b.month ? -1 : 1))) {
    const next = proposals.get(c.id);
    if (next === undefined || next === c.proposedAmount) continue;
    const typed = c.amount !== c.proposedAmount;
    const paid = payments.some((p) => !p.deleted && p.chargeId === c.id);
    if (typed || paid) out.kept.push(c.month);
    else out.revised.push({ id: c.id, month: c.month, proposedAmount: next });
  }
  return out;
}
