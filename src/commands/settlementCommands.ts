// Settlement command (ADR-0004): the deliberate step after a lease has ended. One batched write that
// turns each deduction into a charge, draws the advance down against everything owed through the same
// Advance Adjustment mechanism used mid-lease, and freezes the reckoning at /settlements/{leaseId}.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import { deriveLedger } from '../domain/ledger';
import { isRunning, type Portfolio } from '../domain/portfolio';
import { allocateDrawdown, deriveSettlement, type Deduction, type SettlementView } from '../domain/settlement';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export type SettlementErrorCode = 'lease-not-found' | 'lease-running' | 'already-settled' | 'deduction-invalid';

export class SettlementError extends Error {
  constructor(readonly code: SettlementErrorCode) {
    super(code);
  }
}

export type SettlementInput = { leaseId: string; deductions: Deduction[] };

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

/**
 * Settles an ended lease. Refuses only the impossible: no such lease, a lease still running (the
 * tenant has not left), one already settled (frozen), or a deduction with no words or no positive
 * whole amount. Anything the advance cannot cover is not refused: it stays an unpaid charge.
 */
export async function settleLease(ctx: CommandContext, portfolio: Portfolio, input: SettlementInput, today: PakistanDate): Promise<SettlementView> {
  const lease = portfolio.leases.find((l) => l.id === input.leaseId && !l.deleted);
  if (!lease) throw new SettlementError('lease-not-found');
  if (isRunning(lease, today)) throw new SettlementError('lease-running');
  if (portfolio.settlements.some((s) => s.leaseId === lease.id)) throw new SettlementError('already-settled');
  const deductions = input.deductions.map((d) => ({ description: d.description.trim(), amount: d.amount }));
  if (deductions.some((d) => d.description === '' || !Number.isSafeInteger(d.amount) || d.amount <= 0)) throw new SettlementError('deduction-invalid');

  const view = deriveSettlement(lease, portfolio.charges, portfolio.payments, deductions, today);
  const batch = writeBatch(getFirestore());

  const deductionIds = deductions.map(() => `${lease.id}_repair-${doc(col(ctx, 'charges')).id}`);
  deductions.forEach((d, i) => {
    batch.set(doc(col(ctx, 'charges'), deductionIds[i]), { leaseId: lease.id, month: today.slice(0, 7), kind: 'repair', amount: d.amount, note: d.description, deleted: false });
  });

  const unpaid = deriveLedger(lease, portfolio.charges, portfolio.payments, today).lines.filter((l) => l.unpaid > 0).map((l) => ({ id: l.chargeId, unpaid: l.unpaid }));
  const targets = [...unpaid, ...deductions.map((d, i) => ({ id: deductionIds[i], unpaid: d.amount }))];
  for (const draw of allocateDrawdown(view.advanceHeld, targets)) {
    batch.set(doc(col(ctx, 'payments')), {
      leaseId: lease.id, target: 'charge', source: 'advance', chargeId: draw.id, amount: draw.amount,
      dateReceived: today, note: 'Settlement', recordedBy: ctx.uid, recordedAt: serverTimestamp(), deleted: false,
    });
  }

  batch.set(doc(col(ctx, 'settlements'), lease.id), {
    leaseId: lease.id, settledOn: today, settledBy: ctx.uid, settledAt: serverTimestamp(),
    advanceHeld: view.advanceHeld, arrears: view.arrears, deductions, deductionChargeIds: deductionIds, deductionsTotal: view.deductionsTotal,
    owed: view.owed, appliedFromAdvance: view.appliedFromAdvance, net: view.net, refund: view.refund, forfeited: view.forfeited,
    tenantOwes: view.tenantOwes, nonRefundable: view.nonRefundable,
  });
  batch.set(doc(col(ctx, 'activity')), { type: 'leaseSettled', by: ctx.uid, at: serverTimestamp(), leaseId: lease.id, amount: view.refund });
  await batch.commit();
  return view;
}
