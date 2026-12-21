// Charge commands (ADR-0004). Rent charges are derived, not entered, so generation writes no
// activity record; a landlord's typed amount does.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import { MANUAL_CHARGE_KINDS, type ManualChargeKind, type Portfolio } from '../domain/portfolio';
import { missingCharges } from '../domain/rentSchedule';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export class ChargeError extends Error {
  constructor(readonly code: 'amount-invalid' | 'kind-invalid' | 'lease-not-found') {
    super(code);
  }
}

const BATCH_LIMIT = 400; // Firestore caps a batch at 500 writes

const charges = (ctx: Pick<CommandContext, 'portfolioId'>) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/charges`);

/**
 * Writes every rent charge due as of `today` that the portfolio lacks. Idempotent: ids are
 * `{leaseId}_{YYYY-MM}`, and the write merges, so a device that generated late (offline) can never
 * erase a typed amount or a soft-delete another device recorded. Returns how many were written.
 */
export async function generateRentCharges(ctx: Pick<CommandContext, 'portfolioId'>, portfolio: Portfolio, today: PakistanDate): Promise<number> {
  const due = missingCharges(portfolio, today);
  for (let i = 0; i < due.length; i += BATCH_LIMIT) {
    const batch = writeBatch(getFirestore());
    for (const c of due.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(charges(ctx), c.id), { leaseId: c.leaseId, month: c.month, kind: 'rent', proposedAmount: c.proposedAmount }, { merge: true });
    }
    await batch.commit();
  }
  return due.length;
}

/** The negotiated figure wins over the computed one (SPEC); the proposal stays on the charge. */
export async function overwriteChargeAmount(ctx: CommandContext, chargeId: string, amount: Money): Promise<void> {
  if (amount < 0) throw new ChargeError('amount-invalid');
  const batch = writeBatch(getFirestore());
  batch.update(doc(charges(ctx), chargeId), { amountOverride: amount });
  batch.set(doc(collection(getFirestore(), `portfolios/${ctx.portfolioId}/activity`)), {
    type: 'chargeAmountSet', by: ctx.uid, at: serverTimestamp(), chargeId, amount,
  });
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

  const id = `${lease.id}_${input.kind}-${doc(charges(ctx)).id}`;
  const batch = writeBatch(getFirestore());
  batch.set(doc(charges(ctx), id), { leaseId: lease.id, month: today.slice(0, 7), kind: input.kind, amount: input.amount, note: input.note.trim(), deleted: false });
  batch.set(doc(collection(getFirestore(), `portfolios/${ctx.portfolioId}/activity`)), {
    type: 'chargeAdded', by: ctx.uid, at: serverTimestamp(), chargeId: id, leaseId: lease.id, kind: input.kind, amount: input.amount,
  });
  await batch.commit();
  return id;
}

/** Soft delete (nothing financial is hard-deleted): the charge stays on record, flagged. */
export async function deleteCharge(ctx: CommandContext, chargeId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(charges(ctx), chargeId), { deleted: true });
  batch.set(doc(collection(getFirestore(), `portfolios/${ctx.portfolioId}/activity`)), { type: 'chargeDeleted', by: ctx.uid, at: serverTimestamp(), chargeId });
  await batch.commit();
}
