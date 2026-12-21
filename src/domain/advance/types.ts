import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';

// One instalment of the advance, with the running total held after it.
export type AdvanceReceipt = { paymentId: string; dateReceived: PakistanDate; amount: Money; runningTotal: Money };

export type AdvanceView = {
  agreed: Money;
  received: Money;
  /** Agreed but not yet received; never negative. */
  outstanding: Money;
  /** What the landlord is holding now. Adjustments (ticket 13) will draw this down. */
  held: Money;
  nonRefundable: boolean;
  receipts: AdvanceReceipt[];
};
