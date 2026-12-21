import { add, money, subtract } from '../money';
import type { Lease, Payment } from '../portfolio';
import type { AdvanceAdjustment, AdvanceReceipt, AdvanceView } from './types';

// The advance is its own balance, built only from payments targeted at it. It shares nothing with
// deriveLedger's rent figures: no advance payment is ever counted as rent, and vice versa.
export function deriveAdvance(lease: Lease, payments: Payment[]): AdvanceView {
  const mine = payments
    .filter((p) => p.leaseId === lease.id && !p.deleted && p.target === 'advance')
    .sort((a, b) => (a.dateReceived < b.dateReceived ? -1 : a.dateReceived > b.dateReceived ? 1 : 0));
  let running = money(0);
  const receipts: AdvanceReceipt[] = mine.map((p) => {
    running = add(running, p.amount);
    return { paymentId: p.id, dateReceived: p.dateReceived, amount: p.amount, runningTotal: running };
  });
  const adjustments: AdvanceAdjustment[] = payments
    .filter((p) => p.leaseId === lease.id && !p.deleted && p.target === 'charge' && p.source === 'advance')
    .sort((a, b) => (a.dateReceived < b.dateReceived ? -1 : a.dateReceived > b.dateReceived ? 1 : 0))
    .map((p) => ({ paymentId: p.id, chargeId: p.chargeId!, dateReceived: p.dateReceived, amount: p.amount }));
  const adjusted = adjustments.reduce((a, x) => add(a, x.amount), money(0));
  return {
    agreed: lease.advanceAgreed,
    received: running,
    outstanding: money(Math.max(0, subtract(lease.advanceAgreed, running))),
    adjusted,
    held: money(running - adjusted),
    nonRefundable: lease.advanceNonRefundable === true,
    receipts,
    adjustments,
  };
}
