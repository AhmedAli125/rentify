import { deriveAdvance } from '../advance';
import { deriveLedger } from '../ledger';
import { add, money, type Money } from '../money';
import type { Charge, Lease, Payment } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';
import type { Deduction, SettlementView } from './types';

const sum = (xs: Money[]): Money => xs.reduce((a, b) => add(a, b), money(0));

/**
 * The reckoning when the lease ends (pure: no I/O, no clock): advance held, less arrears, less itemised
 * deductions. The Advance stays its own balance; arrears come from the Ledger and the advance from
 * deriveAdvance, and neither is ever folded into the other. Arrears here is everything still unpaid
 * on the lease, including a final month whose rent window has not yet closed: the tenant has gone.
 * A non-refundable advance still meets what is owed, but no refund arises from the remainder.
 */
export function deriveSettlement(lease: Lease, charges: Charge[], payments: Payment[], deductions: Deduction[], asOf: PakistanDate): SettlementView {
  const held = deriveAdvance(lease, payments).held;
  const arrears = deriveLedger(lease, charges, payments, asOf).remaining;
  const deductionsTotal = sum(deductions.map((d) => d.amount));
  const owed = add(arrears, deductionsTotal);
  const net = money(held - owed);
  const nonRefundable = lease.advanceNonRefundable === true;
  return {
    advanceHeld: held, arrears, deductions, deductionsTotal, owed,
    appliedFromAdvance: money(Math.min(held, owed)),
    net,
    refund: money(nonRefundable ? 0 : Math.max(0, net)),
    forfeited: money(nonRefundable ? Math.max(0, net) : 0),
    tenantOwes: money(Math.max(0, -net)),
    nonRefundable,
  };
}

/** Spreads the advance held over what is owed, in the order given, never past what each owes. */
export function allocateDrawdown(held: Money, targets: Array<{ id: string; unpaid: Money }>): Array<{ id: string; amount: Money }> {
  let left = held;
  const out: Array<{ id: string; amount: Money }> = [];
  for (const t of targets) {
    const amount = money(Math.min(left, t.unpaid));
    if (amount <= 0) continue;
    out.push({ id: t.id, amount });
    left = money(left - amount);
  }
  return out;
}
