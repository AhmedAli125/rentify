// Charge commands (ADR-0004). Rent charges are derived, not entered, so generation writes no
// activity record; a landlord's typed amount does.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import type { Portfolio } from '../domain/portfolio';
import { missingCharges } from '../domain/rentSchedule';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export class ChargeError extends Error {
  constructor(readonly code: 'amount-invalid') {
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
