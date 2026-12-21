// Charge commands (ADR-0004). Rent charges are derived, not entered, so generation writes no
// activity record; a landlord's typed amount does.
import { doc, getFirestore, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import { MANUAL_CHARGE_KINDS, monthOf, type ManualChargeKind, type Portfolio } from '../domain/portfolio';
import { missingCharges } from '../domain/rentSchedule';
import type { PakistanDate } from '../platform/clock';
import { col, logActivity, type CommandContext } from './shared';

export class ChargeError extends Error {
  constructor(readonly code: 'amount-invalid' | 'kind-invalid' | 'lease-not-found') {
    super(code);
  }
}

const BATCH_LIMIT = 400; // Firestore caps a batch at 500 writes


/**
 * Writes every rent charge due as of `today` that the portfolio lacks. Idempotent: ids are
 * `{leaseId}_{YYYY-MM}`, and the write merges, so a device that generated late (offline) can never
 * erase a typed amount, a soft-delete or a re-proposal (`revisedProposal`, from raising rent or ending
 * a lease) another device recorded. It only ever sets the fields below, and `proposedAmount` there is the
 * schedule's own figure, which every device derives identically from the same rent periods. Returns how
 * many were written.
 */
export async function generateRentCharges(ctx: Pick<CommandContext, 'portfolioId'>, portfolio: Portfolio, today: PakistanDate): Promise<number> {
  const due = missingCharges(portfolio, today);
  for (let i = 0; i < due.length; i += BATCH_LIMIT) {
    const batch = writeBatch(getFirestore());
    for (const c of due.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(col(ctx, 'charges'), c.id), { leaseId: c.leaseId, month: c.month, kind: 'rent', proposedAmount: c.proposedAmount }, { merge: true });
    }
    await batch.commit();
  }
  return due.length;
}

/** The negotiated figure wins over the computed one (SPEC); the proposal stays on the charge. */
export async function overwriteChargeAmount(ctx: CommandContext, chargeId: string, amount: Money): Promise<void> {
  if (amount < 0) throw new ChargeError('amount-invalid');
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'charges'), chargeId), { amountOverride: amount });
  logActivity(batch, ctx, { type: 'chargeAmountSet', chargeId, amount });
  await batch.commit();
}

export type ChargeInput = { leaseId: string; kind: ManualChargeKind; amount: Money; note: string };

/**
 * A charge entered by hand: repair, late fee or other. Rent is generated, never entered here. The id
 * is `{leaseId}_{kind}-{random}`, so it can never collide with a rent charge's `{leaseId}_{YYYY-MM}`.
 * Dated to the month it is added; the ledger then treats it exactly as it treats rent.
 */
export async function addCharge(ctx: CommandContext, portfolio: Portfolio, input: ChargeInput, today: PakistanDate): Promise<string> {
  if (!MANUAL_CHARGE_KINDS.includes(input.kind)) throw new ChargeError('kind-invalid');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new ChargeError('amount-invalid');
  const lease = portfolio.leases.find((l) => l.id === input.leaseId && !l.deleted);
  if (!lease) throw new ChargeError('lease-not-found');

  const id = `${lease.id}_${input.kind}-${doc(col(ctx, 'charges')).id}`;
  const batch = writeBatch(getFirestore());
  batch.set(doc(col(ctx, 'charges'), id), { leaseId: lease.id, month: monthOf(today), kind: input.kind, amount: input.amount, note: input.note.trim(), deleted: false });
  logActivity(batch, ctx, { type: 'chargeAdded', chargeId: id, leaseId: lease.id, kind: input.kind, amount: input.amount });
  await batch.commit();
  return id;
}

/** Soft delete (nothing financial is hard-deleted): the charge stays on record, flagged. */
export async function deleteCharge(ctx: CommandContext, chargeId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'charges'), chargeId), { deleted: true });
  logActivity(batch, ctx, { type: 'chargeDeleted', chargeId });
  await batch.commit();
}
