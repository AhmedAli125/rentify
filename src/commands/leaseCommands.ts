// Lease commands (ADR-0004). Rent is a series of periods: raising it appends one, never edits one,
// and nothing here runs on its own (no automatic escalation). Renewal moves the end date of the same
// lease so the ledger stays continuous.
import { arrayUnion, doc, getFirestore, writeBatch } from '@react-native-firebase/firestore';

import { planEnd } from '../domain/leaseEnd';
import { reproposeFrom } from '../domain/rentSchedule';
import type { Money } from '../domain/money';
import { isRunning, monthOf, type Lease, type Month, type Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import { col, logActivity, type CommandContext } from './shared';

export type LeaseErrorCode = 'rent-required' | 'before-lease-start' | 'not-after-latest-period' | 'no-end-date' | 'end-not-later' | 'day-outside-window'
  | 'lease-not-found' | 'end-before-start' | 'end-not-earlier' | 'already-ended';

export class LeaseError extends Error {
  constructor(readonly code: LeaseErrorCode) {
    super(code);
  }
}


/**
 * Adds a rent period effective from a month. Months before it keep what they were charged. Charges
 * that already exist from that month on are re-proposed at the new rent (as `revisedProposal`, which a
 * late rent generation can never overwrite), except any the landlord typed over or that already have
 * a payment against them: those are returned in `kept` so the screen can tell the landlord. A decrease
 * is allowed: negotiated rent is legitimate. The period write unions into the array, so two devices
 * raising offline both land.
 */
export async function raiseRent(
  ctx: CommandContext, lease: Lease, input: { effectiveFrom: Month; amount: Money }, portfolio: Pick<Portfolio, 'charges' | 'payments'>,
): Promise<{ revised: Month[]; kept: Month[] }> {
  if (input.amount <= 0) throw new LeaseError('rent-required');
  if (input.effectiveFrom < monthOf(lease.startDate)) throw new LeaseError('before-lease-start');
  const latest = lease.rentPeriods.reduce((m, p) => (p.effectiveFrom > m ? p.effectiveFrom : m), '');
  if (input.effectiveFrom <= latest) throw new LeaseError('not-after-latest-period');

  const period = { effectiveFrom: input.effectiveFrom, amount: input.amount };
  const plan = reproposeFrom({ ...lease, rentPeriods: [...lease.rentPeriods, period] }, input.effectiveFrom, portfolio.charges, portfolio.payments);

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), lease.id), { rentPeriods: arrayUnion(period) });
  for (const c of plan.revised) batch.update(doc(col(ctx, 'charges'), c.id), { revisedProposal: c.proposedAmount });
  logActivity(batch, ctx, { type: 'rentRaised', leaseId: lease.id, effectiveFrom: input.effectiveFrom, amount: input.amount });
  await batch.commit();
  return { revised: plan.revised.map((c) => c.month), kept: plan.kept };
}

/** Renewal: a later end date on the same lease. */
export async function extendLease(ctx: CommandContext, lease: Lease, endDate: PakistanDate): Promise<void> {
  if (!lease.endDate) throw new LeaseError('no-end-date');
  if (endDate <= lease.endDate) throw new LeaseError('end-not-later');

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), lease.id), { endDate });
  logActivity(batch, ctx, { type: 'leaseExtended', leaseId: lease.id, endDate });
  await batch.commit();
}

/**
 * The landlord's override of the Expected Pay Day: a day inside the rent window (1 to 15), or null to
 * go back to the learned one. Refused outside the window because clamping there is deliberate.
 */
export async function setExpectedPayDayOverride(ctx: CommandContext, lease: Lease, day: number | null): Promise<void> {
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > 15)) throw new LeaseError('day-outside-window');

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), lease.id), { expectedPayDayOverride: day });
  logActivity(batch, ctx, { type: 'expectedPayDaySet', leaseId: lease.id, day });
  await batch.commit();
}

/**
 * Ends a lease: `endDate` becomes the last day it runs. Deletes nothing: the lease,
 * its charges, payments and tenant all stay, and payments keep being accepted. The final month's rent is
 * re-proposed prorated by days (a typed amount still wins; written as `revisedProposal` so a stale device's rent generation cannot undo it), and rent charges generated for later months
 * are soft-deleted. Owing money is a warning, not a refusal: the returned `arrears` is what is still
 * unpaid, which settlement (a separate, deliberate step) picks up. Refuses only impossible states.
 */
export async function endLease(ctx: CommandContext, portfolio: Portfolio, leaseId: string, endDate: PakistanDate, today: PakistanDate): Promise<{ arrears: Money }> {
  const lease = portfolio.leases.find((l) => l.id === leaseId && !l.deleted);
  if (!lease) throw new LeaseError('lease-not-found');
  if (!isRunning(lease, today)) throw new LeaseError('already-ended');
  if (endDate < lease.startDate) throw new LeaseError('end-before-start');
  if (lease.endDate !== null && endDate > lease.endDate) throw new LeaseError('end-not-earlier');

  const plan = planEnd(portfolio, lease, endDate, today);
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), leaseId), { endDate });
  if (plan.finalCharge) batch.update(doc(col(ctx, 'charges'), plan.finalCharge.id), { revisedProposal: plan.finalCharge.proposedAmount });
  for (const id of plan.withdrawn) batch.update(doc(col(ctx, 'charges'), id), { deleted: true });
  logActivity(batch, ctx, { type: 'leaseEnded', leaseId, endDate });
  await batch.commit();
  return { arrears: plan.arrears };
}
