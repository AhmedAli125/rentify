// Lease commands (ADR-0004). Rent is a series of periods: raising it appends one, never edits one,
// and nothing here runs on its own (no automatic escalation). Renewal moves the end date of the same
// lease so the ledger stays continuous.
import { arrayUnion, collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import type { Lease, Month } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export type LeaseErrorCode = 'rent-required' | 'before-lease-start' | 'not-after-latest-period' | 'no-end-date' | 'end-not-later' | 'day-outside-window';

export class LeaseError extends Error {
  constructor(readonly code: LeaseErrorCode) {
    super(code);
  }
}

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

/**
 * Adds a rent period effective from a month. Charges already generated keep their amounts (a charge
 * stores its own figure); only charges generated afterwards use the new rent. A decrease is allowed:
 * negotiated rent is legitimate. The write unions into the array, so two devices raising offline both land.
 */
export async function raiseRent(ctx: CommandContext, lease: Lease, input: { effectiveFrom: Month; amount: Money }): Promise<void> {
  if (input.amount <= 0) throw new LeaseError('rent-required');
  if (input.effectiveFrom < lease.startDate.slice(0, 7)) throw new LeaseError('before-lease-start');
  const latest = lease.rentPeriods.reduce((m, p) => (p.effectiveFrom > m ? p.effectiveFrom : m), '');
  if (input.effectiveFrom <= latest) throw new LeaseError('not-after-latest-period');

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), lease.id), { rentPeriods: arrayUnion({ effectiveFrom: input.effectiveFrom, amount: input.amount }) });
  batch.set(doc(col(ctx, 'activity')), {
    type: 'rentRaised', by: ctx.uid, at: serverTimestamp(), leaseId: lease.id, effectiveFrom: input.effectiveFrom, amount: input.amount,
  });
  await batch.commit();
}

/** Renewal: a later end date on the same lease. */
export async function extendLease(ctx: CommandContext, lease: Lease, endDate: PakistanDate): Promise<void> {
  if (!lease.endDate) throw new LeaseError('no-end-date');
  if (endDate <= lease.endDate) throw new LeaseError('end-not-later');

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), lease.id), { endDate });
  batch.set(doc(col(ctx, 'activity')), { type: 'leaseExtended', by: ctx.uid, at: serverTimestamp(), leaseId: lease.id, endDate });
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
  batch.set(doc(col(ctx, 'activity')), { type: 'expectedPayDaySet', by: ctx.uid, at: serverTimestamp(), leaseId: lease.id, day });
  await batch.commit();
}
