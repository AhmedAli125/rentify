import { add, money, subtract, type Money } from '../money';
import { monthOf, type Charge, type Lease, type Payment } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';
import type { CollectionState, LedgerLine, LedgerView } from './types';

const RENT_WINDOW_LAST_DAY = 15;
const sum = (xs: Money[]): Money => xs.reduce((a, b) => add(a, b), money(0));

// Allocation rule (deterministic): a payment goes to the charge it names. Whatever exceeds that
// charge becomes credit, and credit is applied to the oldest unpaid charge first (by month).
// Never to the advance, which is a separate balance.
// The one place every money figure comes from (pure: no I/O, no clock). The advance is its own
// balance: payments aimed at it never touch the ledger figures. Overpayment on a charge becomes
// credit that absorbs the following charges, oldest first.
export function deriveLedger(lease: Lease, charges: Charge[], payments: Payment[], asOf: PakistanDate): LedgerView {
  const month = monthOf(asOf);
  const begun = charges
    .filter((c) => c.leaseId === lease.id && !c.deleted && c.month <= month)
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  const live = payments.filter((p) => p.leaseId === lease.id && !p.deleted);
  const onCharges = live.filter((p) => p.target === 'charge');
  const cash = onCharges.filter((p) => p.source !== 'advance');
  const adjustments = onCharges.filter((p) => p.source === 'advance');

  const direct = new Map<string, Money>();
  for (const p of onCharges) direct.set(p.chargeId!, add(direct.get(p.chargeId!) ?? money(0), p.amount));

  // Money received for a charge that is deleted or has not begun is not lost: it is credit.
  const known = new Set(begun.map((c) => c.id));
  let carry = sum([...direct].filter(([id]) => !known.has(id)).map(([, v]) => v));

  const lines: LedgerLine[] = begun.map((c) => {
    const here = direct.get(c.id) ?? money(0);
    const absorbed = money(Math.min(carry, Math.max(0, c.amount - here)));
    const unpaid = money(Math.max(0, c.amount - here - absorbed));
    carry = money(carry - absorbed + Math.max(0, here - c.amount));
    const adjusted = sum(adjustments.filter((p) => p.chargeId === c.id).map((p) => p.amount));
    return { chargeId: c.id, month: c.month, charged: c.amount, paid: subtract(c.amount, unpaid), unpaid, adjusted: money(Math.min(adjusted, c.amount)) };
  });

  const closed = (l: LedgerLine) => l.month < month || Number(asOf.slice(8, 10)) > RENT_WINDOW_LAST_DAY;
  const remaining = sum(lines.map((l) => l.unpaid));
  const arrears = sum(lines.filter(closed).map((l) => l.unpaid));

  const anyPaid = lines.some((l) => l.paid > 0);
  const collection: CollectionState =
    arrears > 0 ? 'arrears' : remaining === 0 ? 'settled' : anyPaid ? 'partly-paid' : 'in-window';

  return {
    lines,
    collection,
    chargedToDate: sum(begun.map((c) => c.amount)),
    paidToDate: sum(cash.map((p) => p.amount)),
    adjustedToDate: sum(adjustments.map((p) => p.amount)),
    remaining,
    arrears,
    credit: carry,
    advanceAgreed: lease.advanceAgreed,
    advanceReceived: sum(live.filter((p) => p.target === 'advance').map((p) => p.amount)),
    status: arrears > 0 ? 'arrears' : remaining > 0 ? 'unpaid' : 'settled',
  };
}
