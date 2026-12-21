import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';

// One instalment of the advance, with the running total held after it.
export type AdvanceReceipt = { paymentId: string; dateReceived: PakistanDate; amount: Money; runningTotal: Money };

// One draw on the advance against a specific charge. Not cash, and not a receipt.
export type AdvanceAdjustment = { paymentId: string; chargeId: string; dateReceived: PakistanDate; amount: Money };

export type AdvanceView = {
  agreed: Money;
  received: Money;
  /** Agreed but not yet received; never negative. */
  outstanding: Money;
  /** Total drawn out of the advance to settle charges. */
  adjusted: Money;
  /** What the landlord is holding now: received less adjusted. */
  held: Money;
  nonRefundable: boolean;
  receipts: AdvanceReceipt[];
  adjustments: AdvanceAdjustment[];
};
