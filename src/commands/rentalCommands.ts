// Rental commands (ADR-0004): validate the invariants, one batched write, one activity record.
// Screens call these; screens never call Firestore.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Money } from '../domain/money';
import { activeLeaseOnUnit, type Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';

export type RentalErrorCode = 'address-required' | 'tenant-name-required' | 'rent-required' | 'no-units' | 'name-required' | 'unit-occupied' | 'tenant-not-found';

export class RentalError extends Error {
  constructor(readonly code: RentalErrorCode) {
    super(code);
  }
}

export type CommandContext = { portfolioId: string; uid: string };

export type AddRentalInput = {
  // A new property gets exactly one silent unit; an existing one is rented by picking its units.
  place: { kind: 'new'; address: string } | { kind: 'existing'; unitIds: string[] };
  // A returning tenant is picked, not retyped: the same record serves every lease they ever take.
  tenant: { name: string; phone: string; cnic?: string; alternateContact?: string; notes?: string } | { existingId: string };
  rent: Money;
  advanceAgreed: Money;
  advanceNonRefundable?: boolean;
  startDate: PakistanDate;
};

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

/** Creates Property + Unit (if new), Tenant and Lease together. Returns the lease id. */
export async function addRental(ctx: CommandContext, portfolio: Portfolio, input: AddRentalInput): Promise<string> {
  const { place, tenant } = input;
  if (place.kind === 'new' && !place.address.trim()) throw new RentalError('address-required');
  if (place.kind === 'existing' && place.unitIds.length === 0) throw new RentalError('no-units');
  if ('existingId' in tenant) {
    if (!portfolio.tenants.some((t) => t.id === tenant.existingId)) throw new RentalError('tenant-not-found');
  } else if (!tenant.name.trim()) throw new RentalError('tenant-name-required');
  if (input.rent <= 0) throw new RentalError('rent-required');
  // Occupancy is judged on the day the new lease starts: a lease that has ended before then does not block it.
  if (place.kind === 'existing' && place.unitIds.some((id) => activeLeaseOnUnit(portfolio, id, input.startDate))) {
    throw new RentalError('unit-occupied');
  }

  const batch = writeBatch(getFirestore());
  let unitIds: string[];
  if (place.kind === 'new') {
    const property = doc(col(ctx, 'properties'));
    const unit = doc(col(ctx, 'units'));
    batch.set(property, { address: place.address.trim() });
    batch.set(unit, { propertyId: property.id, name: '', implicit: true });
    unitIds = [unit.id];
  } else {
    unitIds = place.unitIds;
  }
  const tenantRef = 'existingId' in tenant ? doc(col(ctx, 'tenants'), tenant.existingId) : doc(col(ctx, 'tenants'));
  const leaseRef = doc(col(ctx, 'leases'));
  if (!('existingId' in tenant)) {
    batch.set(tenantRef, {
      name: tenant.name.trim(),
      phone: tenant.phone.trim(),
      cnic: tenant.cnic?.trim() ?? '',
      alternateContact: tenant.alternateContact?.trim() ?? '',
      notes: tenant.notes?.trim() ?? '',
    });
  }
  batch.set(leaseRef, {
    tenantId: tenantRef.id,
    unitIds,
    startDate: input.startDate,
    endDate: null,
    rentPeriods: [{ effectiveFrom: input.startDate.slice(0, 7), amount: input.rent }],
    advanceAgreed: input.advanceAgreed,
    advanceNonRefundable: input.advanceNonRefundable === true,
    deleted: false,
  });
  batch.set(doc(col(ctx, 'activity')), { type: 'rentalAdded', by: ctx.uid, at: serverTimestamp(), leaseId: leaseRef.id });
  await batch.commit();
  return leaseRef.id;
}

/** Adds a named unit to an existing property; the property's silent unit stays. */
export async function addUnit(ctx: CommandContext, _portfolio: Portfolio, input: { propertyId: string; name: string }): Promise<string> {
  if (!input.name.trim()) throw new RentalError('name-required');
  const batch = writeBatch(getFirestore());
  const unit = doc(col(ctx, 'units'));
  batch.set(unit, { propertyId: input.propertyId, name: input.name.trim(), implicit: false });
  batch.set(doc(col(ctx, 'activity')), { type: 'unitAdded', by: ctx.uid, at: serverTimestamp(), unitId: unit.id });
  await batch.commit();
  return unit.id;
}
