import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';

export type Property = { id: string; address: string };

// `implicit` marks the one unit a property gets silently; it is hidden until a second unit exists.
export type Unit = { id: string; propertyId: string; name: string; implicit: boolean };

export type Tenant = {
  id: string;
  name: string;
  phone: string;
  cnic: string;
  alternateContact: string;
  notes: string;
};

// Rent is a series of periods; `effectiveFrom` is a month, 'YYYY-MM'. Raising rent appends one.
export type RentPeriod = { effectiveFrom: string; amount: Money };

// The advance is its own balance and never enters the Ledger; the lease only records what was agreed.
export type Lease = {
  id: string;
  tenantId: string;
  unitIds: string[];
  startDate: PakistanDate;
  endDate: PakistanDate | null;
  rentPeriods: RentPeriod[];
  advanceAgreed: Money;
  /** Changes no mechanics, only the settlement. Absent means refundable. */
  advanceNonRefundable?: boolean;
  deleted: boolean;
};

// A month, 'YYYY-MM'.
export type Month = string;

// A rent charge, id `{leaseId}_{YYYY-MM}` (ADR-0002). `proposedAmount` is what the schedule derived
// (prorated for a mid-month start); `amount` is what stands: the landlord's typed figure if any.
export type Charge = {
  id: string;
  leaseId: string;
  month: Month;
  kind: 'rent';
  proposedAmount: Money;
  amount: Money;
  deleted: boolean;
};

export type PaymentMethod = 'cash' | 'bank-transfer' | 'jazzcash' | 'easypaisa' | 'cheque';
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['cash', 'bank-transfer', 'jazzcash', 'easypaisa', 'cheque'];

// Money received, recorded by hand. A payment targets one charge or the advance, never both: the
// advance is its own balance and never enters the Ledger. `dateReceived` is when the tenant paid;
// when it was recorded is `recordedAt` in the store.
export type Payment = {
  id: string;
  leaseId: string;
  target: 'charge' | 'advance';
  /** An Advance Adjustment is a charge payment whose source is the advance, not cash. Absent means cash. */
  source?: 'cash' | 'advance';
  chargeId: string | null;
  amount: Money;
  /** Null for an advance adjustment: no money changed hands. */
  method: PaymentMethod | null;
  dateReceived: PakistanDate;
  note: string;
  recordedBy: string;
  deleted: boolean;
};

export type Portfolio = {
  properties: Property[];
  units: Unit[];
  tenants: Tenant[];
  leases: Lease[];
  charges: Charge[];
  payments: Payment[];
};

export const emptyPortfolio: Portfolio = { properties: [], units: [], tenants: [], leases: [], charges: [], payments: [] };
