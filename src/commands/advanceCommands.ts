// Advance commands (ADR-0004). Receiving the advance is an ordinary payment (paymentCommands, target
// 'advance'); this only records whether it is refundable, which changes no mechanics, only settlement.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import { deriveAdvance } from '../domain/advance';
import type { Money } from '../domain/money';
import type { Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

export async function setAdvanceNonRefundable(ctx: CommandContext, leaseId: string, nonRefundable: boolean): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), leaseId), { advanceNonRefundable: nonRefundable });
  batch.set(doc(col(ctx, 'activity')), { type: 'advanceRefundabilityChanged', by: ctx.uid, at: serverTimestamp(), leaseId, nonRefundable });
  await batch.commit();
}

export type AdvanceAdjustmentErrorCode = 'amount-invalid' | 'lease-not-found' | 'charge-not-found' | 'exceeds-advance';

export class AdvanceAdjustmentError extends Error {
  constructor(readonly code: AdvanceAdjustmentErrorCode) {
    super(code);
  }
}

export type AdvanceAdjustmentWarning = { code: 'charge-already-settled' } | { code: 'overpays-charge'; excess: number };

export type AdvanceAdjustmentInput = { leaseId: string; chargeId: string; amount: Money; note?: string };

/** What the landlord should double-check. Pure; the screen calls it live and the command on save. */
export function adjustmentWarnings(portfolio: Portfolio, input: AdvanceAdjustmentInput): AdvanceAdjustmentWarning[] {
  const charge = portfolio.charges.find((c) => c.id === input.chargeId && !c.deleted);
  if (!charge) return [];
  // Judged on the charge's own books, cash and adjustments alike: was it already paid?
  const paidOnIt = portfolio.payments
    .filter((p) => !p.deleted && p.target === 'charge' && p.chargeId === charge.id)
    .reduce((a, p) => a + p.amount, 0);
  if (paidOnIt >= charge.amount) return [{ code: 'charge-already-settled' }];
  if (paidOnIt + input.amount > charge.amount) return [{ code: 'overpays-charge', excess: paidOnIt + input.amount - charge.amount }];
  return [];
}

/**
 * Settle a charge out of the advance: no cash, the advance held goes down by the same amount. One
 * batched write (the payment and its activity record). Refuses only the impossible: more than the
 * advance still held.
 */
export async function adjustFromAdvance(
  ctx: CommandContext, portfolio: Portfolio, input: AdvanceAdjustmentInput, today: PakistanDate,
): Promise<{ id: string; warnings: AdvanceAdjustmentWarning[] }> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new AdvanceAdjustmentError('amount-invalid');
  const lease = portfolio.leases.find((l) => l.id === input.leaseId && !l.deleted);
  if (!lease) throw new AdvanceAdjustmentError('lease-not-found');
  if (!portfolio.charges.some((c) => c.id === input.chargeId && c.leaseId === lease.id && !c.deleted)) throw new AdvanceAdjustmentError('charge-not-found');
  if (input.amount > deriveAdvance(lease, portfolio.payments).held) throw new AdvanceAdjustmentError('exceeds-advance');
  const warnings = adjustmentWarnings(portfolio, input);

  const ref = doc(col(ctx, 'payments'));
  const batch = writeBatch(getFirestore());
  batch.set(ref, {
    leaseId: lease.id, target: 'charge', source: 'advance', chargeId: input.chargeId, amount: input.amount,
    dateReceived: today, note: (input.note ?? '').trim(), recordedBy: ctx.uid, recordedAt: serverTimestamp(), deleted: false,
  });
  batch.set(doc(col(ctx, 'activity')), {
    type: 'advanceAdjusted', by: ctx.uid, at: serverTimestamp(), paymentId: ref.id, leaseId: lease.id, chargeId: input.chargeId, amount: input.amount,
  });
  await batch.commit();
  return { id: ref.id, warnings };
}
