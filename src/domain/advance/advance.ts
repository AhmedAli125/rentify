import { add, money, subtract, type Money } from '../money';
import type { Lease, Payment } from '../portfolio';
import type { AdvanceReceipt, AdvanceView } from './types';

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
  return {
    agreed: lease.advanceAgreed,
    received: running,
    outstanding: money(Math.max(0, subtract(lease.advanceAgreed, running))),
    held: running,
    nonRefundable: lease.advanceNonRefundable === true,
    receipts,
  };
}
