import type { Money } from '../money';
export type { Payment, PaymentMethod } from '../portfolio';

// One charge on the statement, with what has been put against it (cash directly, plus any credit
// carried from earlier overpayments).
export type LedgerLine = { chargeId: string; month: string; due: Money; paid: Money; unpaid: Money };

export type LedgerView = {
  lines: LedgerLine[];
  chargedToDate: Money;
  paidToDate: Money;
  /** Unpaid across every charge begun so far, whether or not its rent window has closed. */
  remaining: Money;
  /** The part of `remaining` whose rent window (1st to 15th) has closed. */
  arrears: Money;
  /** Overpayment not yet absorbed by a charge. */
  credit: Money;
  advanceAgreed: Money;
  advanceReceived: Money;
  status: 'settled' | 'due' | 'arrears';
};
