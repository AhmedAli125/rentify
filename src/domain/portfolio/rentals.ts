import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';
import { monthOf } from './month';
import type { Lease, Portfolio } from './types';

export type RentalRow = { leaseId: string; tenantName: string; places: string[]; rent: Money; /** The last day it ran, once that day has passed; null while it is still running. */ endedOn: PakistanDate | null; /** The last day it runs, while it is still running and has one; otherwise null. */ endsOn: PakistanDate | null };

// The rent period in effect on `asOf`: the latest one whose month has begun.
export function currentRent(lease: Lease, asOf: PakistanDate): Money {
  const month = monthOf(asOf);
  const started = lease.rentPeriods.filter((p) => p.effectiveFrom <= month);
  const period = started.length ? started[started.length - 1] : lease.rentPeriods[0];
  return period.amount;
}

/**
 * The one answer to "is this lease still running?" (ticket 15). `endDate` is the last day the lease
 * runs: a renewal moves it later, ending a lease early moves it to the last day of the lease, and null means
 * open-ended. The lease runs through that day and has ended from the next. Home, add-rental and the
 * rent schedule all go through here, so the three never disagree.
 */
export const isRunning = (lease: Lease, asOf: PakistanDate): boolean => !lease.deleted && (lease.endDate === null || lease.endDate >= asOf);

export function activeLeaseOnUnit(portfolio: Portfolio, unitId: string, asOf: PakistanDate): Lease | undefined {
  return portfolio.leases.find((l) => isRunning(l, asOf) && l.unitIds.includes(unitId));
}

/**
 * Another live lease that held one of this lease's units on any day this one did. Used to refuse
 * bringing a deleted lease back over a tenancy that has since taken its place (SPEC: second active
 * lease). Ends are inclusive, as in `isRunning`.
 */
export function overlappingLease(portfolio: Portfolio, lease: Lease): Lease | undefined {
  const last = (l: Lease) => l.endDate ?? '9999-12-31';
  return portfolio.leases.find(
    (o) => o.id !== lease.id && !o.deleted && o.unitIds.some((u) => lease.unitIds.includes(u)) && o.startDate <= last(lease) && lease.startDate <= last(o),
  );
}

/** Every live lease the tenant has had, newest first: the same tenant record outlives its leases. */
export function tenantLeases(portfolio: Portfolio, tenantId: string): Lease[] {
  return portfolio.leases
    .filter((l) => !l.deleted && l.tenantId === tenantId)
    .sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
}

export function listRentals(portfolio: Portfolio, asOf: PakistanDate): RentalRow[] {
  return portfolio.leases
    .filter((l) => !l.deleted)
    .map((lease) => ({
      leaseId: lease.id,
      tenantName: portfolio.tenants.find((t) => t.id === lease.tenantId)?.name ?? '',
      places: lease.unitIds.map((id) => placeName(portfolio, id)),
      rent: currentRent(lease, asOf),
      endedOn: isRunning(lease, asOf) ? null : lease.endDate,
      endsOn: isRunning(lease, asOf) ? lease.endDate : null,
    }));
}

export function placeName(portfolio: Portfolio, unitId: string): string {
  const unit = portfolio.units.find((u) => u.id === unitId);
  const property = portfolio.properties.find((p) => p.id === unit?.propertyId);
  if (!unit || !property) return '';
  const siblings = portfolio.units.filter((u) => u.propertyId === property.id).length;
  return siblings > 1 && unit.name ? `${property.address} - ${unit.name}` : property.address;
}
