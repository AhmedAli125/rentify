// Soft delete and restore for financial records (ADR-0004). Nothing financial is hard-deleted:
// a deleted record keeps its data, flagged, so any landlord can bring it back from the activity feed.
// Payment deletion lives in paymentCommands; the rest of the deletes and every restore live here.
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import type { Portfolio } from '../domain/portfolio';
import type { CommandContext } from './rentalCommands';

export type RestoreErrorCode = 'not-found' | 'not-deleted' | 'lease-deleted';

export class RestoreError extends Error {
  constructor(readonly code: RestoreErrorCode) {
    super(code);
  }
}

export type RestorableKind = 'payment' | 'charge' | 'lease';
const COLLECTION: Record<RestorableKind, string> = { payment: 'payments', charge: 'charges', lease: 'leases' };

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

export async function deleteCharge(ctx: CommandContext, chargeId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'charges'), chargeId), { deleted: true });
  batch.set(doc(col(ctx, 'activity')), { type: 'chargeDeleted', by: ctx.uid, at: serverTimestamp(), chargeId });
  await batch.commit();
}

export async function deleteLease(ctx: CommandContext, leaseId: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, 'leases'), leaseId), { deleted: true });
  batch.set(doc(col(ctx, 'activity')), { type: 'leaseDeleted', by: ctx.uid, at: serverTimestamp(), leaseId });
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

  const batch = writeBatch(getFirestore());
  batch.update(doc(col(ctx, COLLECTION[kind]), id), { deleted: false });
  batch.set(doc(col(ctx, 'activity')), { type: 'recordRestored', by: ctx.uid, at: serverTimestamp(), kind, recordId: id });
  await batch.commit();
}
