// Payment commands (ADR-0004): validate, one batched write, an activity record naming the actor.
// Establishes the pattern later writes follow. Only impossible states are refused; anything that
// legitimately happens (overpaying, a backdated payment) comes back as a warning after it is saved.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import { PAYMENT_METHODS, type PaymentMethod, type Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export type PaymentErrorCode = 'amount-invalid' | 'lease-not-found' | 'charge-not-found' | 'method-invalid';

export class PaymentError extends Error {
  constructor(readonly code: PaymentErrorCode) {
    super(code);
  }
}

export type PaymentWarning = { code: 'overpays-charge'; excess: number } | { code: 'before-lease-start' };

export type PaymentInput = {
  leaseId: string;
  target: { kind: 'charge'; chargeId: string } | { kind: 'advance' };
  amount: Money;
  method: PaymentMethod;
  /** Defaults to today. When the money changed hands, not when it was typed in. */
  dateReceived?: PakistanDate;
  note: string;
};

const col = (ctx: Pick<CommandContext, 'portfolioId'>, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

/** What the landlord should double-check. Pure; screens call it live, the command calls it on save. */
export function paymentWarnings(portfolio: Portfolio, input: PaymentInput, today: PakistanDate): PaymentWarning[] {
  const lease = portfolio.leases.find((l) => l.id === input.leaseId);
  if (!lease) return [];
  const warnings: PaymentWarning[] = [];
  if (input.target.kind === 'charge') {
    const chargeId = input.target.chargeId;
    // Judge against the charge's own books, ignoring credit: the question is "was this already paid?".
    const paidOnIt = portfolio.payments
      .filter((p) => !p.deleted && p.target === 'charge' && p.chargeId === chargeId)
      .reduce((a, p) => a + p.amount, 0);
    const charge = portfolio.charges.find((c) => c.id === chargeId && !c.deleted);
    if (charge && paidOnIt + input.amount > charge.amount) warnings.push({ code: 'overpays-charge', excess: paidOnIt + input.amount - charge.amount });
  }
  if ((input.dateReceived ?? today) < lease.startDate) warnings.push({ code: 'before-lease-start' });
  return warnings;
}

export async function recordPayment(
  ctx: CommandContext, portfolio: Portfolio, input: PaymentInput, today: PakistanDate,
): Promise<{ id: string; warnings: PaymentWarning[] }> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new PaymentError('amount-invalid');
  if (!PAYMENT_METHODS.includes(input.method)) throw new PaymentError('method-invalid');
  const lease = portfolio.leases.find((l) => l.id === input.leaseId && !l.deleted);
  if (!lease) throw new PaymentError('lease-not-found');
  if (input.target.kind === 'charge') {
    const chargeId = input.target.chargeId;
    if (!portfolio.charges.some((c) => c.id === chargeId && c.leaseId === lease.id && !c.deleted)) throw new PaymentError('charge-not-found');
  }
  const warnings = paymentWarnings(portfolio, input, today);

  const dateReceived = input.dateReceived ?? today;
  const ref = doc(col(ctx, 'payments'));
  const batch = writeBatch(getFirestore());
  batch.set(ref, {
    leaseId: lease.id,
    target: input.target.kind,
    ...(input.target.kind === 'charge' ? { chargeId: input.target.chargeId } : {}),
    amount: input.amount,
    method: input.method,
    dateReceived,
    note: input.note.trim(),
    recordedBy: ctx.uid,
    recordedAt: serverTimestamp(),
    deleted: false,
  });
  batch.set(doc(col(ctx, 'activity')), {
    type: 'paymentRecorded', by: ctx.uid, at: serverTimestamp(), paymentId: ref.id, leaseId: lease.id, amount: input.amount,
  });
  await batch.commit();
  return { id: ref.id, warnings };
}

/** Soft delete: the payment stays in the record, flagged, so a mistake by anyone is recoverable. */
export async function deletePayment(ctx: CommandContext, paymentId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'payments'), paymentId), { deleted: true });
  batch.set(doc(col(ctx, 'activity')), { type: 'paymentDeleted', by: ctx.uid, at: serverTimestamp(), paymentId });
  await batch.commit();
}
