import type { Money } from '../money';
import type { PakistanDate } from '../../platform/clock';
import type { Lease, Portfolio } from './types';

export type RentalRow = { leaseId: string; tenantName: string; places: string[]; rent: Money };

// The rent period in effect on `asOf`: the latest one whose month has begun.
export function currentRent(lease: Lease, asOf: PakistanDate): Money {
  const month = asOf.slice(0, 7);
  const started = lease.rentPeriods.filter((p) => p.effectiveFrom <= month);
  const period = started.length ? started[started.length - 1] : lease.rentPeriods[0];
  return period.amount;
}

const isActive = (lease: Lease) => !lease.deleted && lease.endDate === null;

export function activeLeaseOnUnit(portfolio: Portfolio, unitId: string): Lease | undefined {
  return portfolio.leases.find((l) => isActive(l) && l.unitIds.includes(unitId));
}

export function listRentals(portfolio: Portfolio, asOf: PakistanDate): RentalRow[] {
  return portfolio.leases
    .filter((l) => !l.deleted)
    .map((lease) => ({
      leaseId: lease.id,
      tenantName: portfolio.tenants.find((t) => t.id === lease.tenantId)?.name ?? '',
      places: lease.unitIds.map((id) => placeName(portfolio, id)),
      rent: currentRent(lease, asOf),
    }));
}

export function placeName(portfolio: Portfolio, unitId: string): string {
  const unit = portfolio.units.find((u) => u.id === unitId);
  const property = portfolio.properties.find((p) => p.id === unit?.propertyId);
  if (!unit || !property) return '';
  const siblings = portfolio.units.filter((u) => u.propertyId === property.id).length;
  return siblings > 1 && unit.name ? `${property.address} - ${unit.name}` : property.address;
}
