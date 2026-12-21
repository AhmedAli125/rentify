// Soft delete and restore for financial records (ADR-0004). Nothing financial is hard-deleted:
// a deleted record keeps its data, flagged, so any landlord can bring it back from the activity feed.
// Payment and charge deletion live in paymentCommands and chargeCommands; lease deletion and every restore live here.
import { doc, getFirestore, writeBatch } from '@react-native-firebase/firestore';

import { overlappingLease, type Lease, type Portfolio } from '../domain/portfolio';
import { col, logActivity, type CommandContext } from './shared';

export type RestoreErrorCode = 'not-found' | 'not-deleted' | 'lease-deleted' | 'unit-occupied';

export class RestoreError extends Error {
  constructor(readonly code: RestoreErrorCode) {
    super(code);
  }
}

export type RestorableKind = 'payment' | 'charge' | 'lease';
const COLLECTION: Record<RestorableKind, string> = { payment: 'payments', charge: 'charges', lease: 'leases' };


export async function deleteLease(ctx: CommandContext, leaseId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), leaseId), { deleted: true });
  logActivity(batch, ctx, { type: 'leaseDeleted', leaseId });
  await batch.commit();
}

/** Clears the deleted flag and records the restore as activity, in one batch. */
export async function restoreRecord(ctx: CommandContext, portfolio: Portfolio, target: { kind: RestorableKind; id: string }): Promise<void> {
  const { kind, id } = target;
  const record = (portfolio[COLLECTION[kind] as 'payments' | 'charges' | 'leases'] as Array<{ id: string; deleted: boolean; leaseId?: string }>).find((r) => r.id === id);
  if (!record) throw new RestoreError('not-found');
  if (!record.deleted) throw new RestoreError('not-deleted');
  // A payment or charge hanging off a deleted lease would reappear on nothing: restore the lease first.
  if (kind !== 'lease' && portfolio.leases.find((l) => l.id === record.leaseId)?.deleted) throw new RestoreError('lease-deleted');
  // A restored lease must not sit beside another tenancy on the same unit: the one impossible state.
  if (kind === 'lease' && overlappingLease(portfolio, record as Lease)) throw new RestoreError('unit-occupied');

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, COLLECTION[kind]), id), { deleted: false });
  logActivity(batch, ctx, { type: 'recordRestored', kind, recordId: id });
  await batch.commit();
}
