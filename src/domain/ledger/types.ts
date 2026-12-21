import type { Money } from '../money';
export type { Payment, PaymentMethod } from '../portfolio';

// One charge on the statement, with what has been put against it (cash directly, plus any credit
// carried from earlier overpayments).
export type LedgerLine = { chargeId: string; month: string; charged: Money; paid: Money; unpaid: Money; /** Part of `paid` that came out of the advance. */ adjusted: Money };

/** Where a lease stands on collection at a date. Arrears wins over everything: the 16th has no grace. */
export type CollectionState = 'settled' | 'in-window' | 'partly-paid' | 'arrears';

export type LedgerView = {
  lines: LedgerLine[];
  chargedToDate: Money;
  /** Cash received against charges. Advance adjustments are not cash and are counted apart. */
  paidToDate: Money;
  adjustedToDate: Money;
  /** Unpaid across every charge begun so far, whether or not its rent window has closed. */
  remaining: Money;
  /** The part of `remaining` whose rent window (1st to 15th) has closed. */
  arrears: Money;
  /** Overpayment not yet absorbed by a charge. */
  credit: Money;
  advanceAgreed: Money;
  advanceReceived: Money;
  collection: CollectionState;
  status: 'settled' | 'unpaid' | 'arrears';
};
