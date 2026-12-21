import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';
import type { Settlement } from '../settlement/types';

// `archived` hides a place that carries history from new use without erasing it (ticket 15).
export type Property = { id: string; address: string; archived?: boolean };

// `implicit` marks the one unit a property gets silently; it is hidden until a second unit exists.
export type Unit = { id: string; propertyId: string; name: string; implicit: boolean; archived?: boolean };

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
  /** Day of the rent window (1 to 15) the landlord has set; wins over the learned Expected Pay Day. */
  expectedPayDayOverride?: number | null;
  /** Changes no mechanics, only the settlement. Absent means refundable. */
  advanceNonRefundable?: boolean;
  deleted: boolean;
};

// A month, 'YYYY-MM'.
export type Month = string;

export type ChargeKind = 'rent' | 'repair' | 'late-fee' | 'other';
/** The kinds a landlord enters by hand; rent is generated, never typed in as a new charge. */
export type ManualChargeKind = Exclude<ChargeKind, 'rent'>;
export const MANUAL_CHARGE_KINDS: readonly ManualChargeKind[] = ['repair', 'late-fee', 'other'];

// A rent charge, id `{leaseId}_{YYYY-MM}` (ADR-0002). `proposedAmount` is what the schedule derived
// (prorated for a mid-month start); `amount` is what stands: the landlord's typed figure if any.
// A manual charge (repair, late fee, other) has no proposal: its typed amount is both, its id is
// `{leaseId}_{kind}-{random}`, and `month` is the month it was added.
export type Charge = {
  id: string;
  leaseId: string;
  month: Month;
  kind: ChargeKind;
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
  /** One frozen record per settled lease, keyed by lease id (ticket 16). */
  settlements: Settlement[];
};

export const emptyPortfolio: Portfolio = { properties: [], units: [], tenants: [], leases: [], charges: [], payments: [], settlements: [] };
