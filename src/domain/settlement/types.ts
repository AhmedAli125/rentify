import type { Money } from '../money';

/** Something the tenant owes for damage, typed by hand: what it was, and how much. */
export type Deduction = { description: string; amount: Money };

export type SettlementView = {
  advanceHeld: Money;
  arrears: Money;
  deductions: Deduction[];
  deductionsTotal: Money;
  /** Arrears plus deductions. */
  owed: Money;
  /** The part of `owed` met out of the advance (an Advance Adjustment each). */
  appliedFromAdvance: Money;
  /** Advance held less owed; positive is in the tenant's favour, negative is in the landlord's. */
  net: Money;
  /** Handed back to the tenant. Always 0 for a non-refundable advance. */
  refund: Money;
  /** Advance left over that a non-refundable advance lets the landlord keep. */
  forfeited: Money;
  /** Still to ask of the tenant once the advance is used up. */
  tenantOwes: Money;
  nonRefundable: boolean;
};

/** The frozen record of a settlement, one per lease (`/settlements/{leaseId}`), never edited. */
export type Settlement = SettlementView & {
  leaseId: string;
  settledOn: string;
  /** Charge ids the deductions became, in the order of `deductions`. */
  deductionChargeIds: string[];
  settledBy: string;
};
