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

export type Portfolio = {
  properties: Property[];
  units: Unit[];
  tenants: Tenant[];
  leases: Lease[];
  charges: Charge[];
};

export const emptyPortfolio: Portfolio = { properties: [], units: [], tenants: [], leases: [], charges: [] };
