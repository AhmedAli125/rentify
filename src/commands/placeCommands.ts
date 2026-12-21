// Property and unit removal (ticket 15, SPEC: History and deletion). A place that carries history is
// archived, never hard-deleted; one that never carried anything may be deleted outright; one that is
// leased right now is refused (an impossible state to resolve silently).
import { collection, doc, getFirestore, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import { isRunning, type Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import type { CommandContext } from './rentalCommands';

export class PlaceError extends Error {
  constructor(readonly code: 'unit-leased' | 'not-found') {
    super(code);
  }
}

export type Removal = 'deleted' | 'archived';

const col = (ctx: CommandContext, name: string) => collection(getFirestore(), `portfolios/${ctx.portfolioId}/${name}`);

// Any lease at all, soft-deleted included, is history: the tenancy stays readable years later.
const hasHistory = (portfolio: Portfolio, unitIds: string[]) => portfolio.leases.some((l) => l.unitIds.some((u) => unitIds.includes(u)));
const isLeased = (portfolio: Portfolio, unitIds: string[], today: PakistanDate) =>
  portfolio.leases.some((l) => isRunning(l, today) && l.unitIds.some((u) => unitIds.includes(u)));

export async function removeUnit(ctx: CommandContext, portfolio: Portfolio, unitId: string, today: PakistanDate): Promise<Removal> {
  if (!portfolio.units.some((u) => u.id === unitId)) throw new PlaceError('not-found');
  if (isLeased(portfolio, [unitId], today)) throw new PlaceError('unit-leased');
  const outcome: Removal = hasHistory(portfolio, [unitId]) ? 'archived' : 'deleted';

  const batch = writeBatch(getFirestore());
  if (outcome === 'archived') batch.update(doc(col(ctx, 'units'), unitId), { archived: true });
  else batch.delete(doc(col(ctx, 'units'), unitId));
  batch.set(doc(col(ctx, 'activity')), { type: 'unitRemoved', by: ctx.uid, at: serverTimestamp(), unitId, outcome });
  await batch.commit();
  return outcome;
}

export async function removeProperty(ctx: CommandContext, portfolio: Portfolio, propertyId: string, today: PakistanDate): Promise<Removal> {
  if (!portfolio.properties.some((p) => p.id === propertyId)) throw new PlaceError('not-found');
  const unitIds = portfolio.units.filter((u) => u.propertyId === propertyId).map((u) => u.id);
  if (isLeased(portfolio, unitIds, today)) throw new PlaceError('unit-leased');
  const outcome: Removal = hasHistory(portfolio, unitIds) ? 'archived' : 'deleted';

  const batch = writeBatch(getFirestore());
  for (const ref of [...unitIds.map((id) => doc(col(ctx, 'units'), id)), doc(col(ctx, 'properties'), propertyId)]) {
    if (outcome === 'archived') batch.update(ref, { archived: true });
    else batch.delete(ref);
  }
  batch.set(doc(col(ctx, 'activity')), { type: 'propertyRemoved', by: ctx.uid, at: serverTimestamp(), propertyId, outcome });
  await batch.commit();
  return outcome;
}
