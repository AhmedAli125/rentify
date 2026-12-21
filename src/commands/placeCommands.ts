// Property and unit removal (ticket 15, SPEC: History and deletion). A place that carries history is
// archived, never hard-deleted; one that never carried anything may be deleted outright; one that is
// leased right now is refused (an impossible state to resolve silently).
import { doc, getFirestore, writeBatch } from '@react-native-firebase/firestore';

import { isRunning, type Portfolio } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import { col, logActivity, type CommandContext } from './shared';

export class PlaceError extends Error {
  constructor(readonly code: 'unit-leased' | 'not-found') {
    super(code);
  }
}

export type Removal = 'deleted' | 'archived';


// Any lease at all, soft-deleted included, is history: the tenancy stays readable years later.
const hasHistory = (portfolio: Portfolio, unitIds: string[]) => portfolio.leases.some((l) => l.unitIds.some((u) => unitIds.includes(u)));
const isLeased = (portfolio: Portfolio, unitIds: string[], today: PakistanDate) =>
  portfolio.leases.some((l) => isRunning(l, today) && l.unitIds.some((u) => unitIds.includes(u)));

/** One batch: archive or hard-delete each place, then log who did it. Shared by units and properties. */
async function removeAll(
  ctx: CommandContext, refs: Array<ReturnType<typeof doc>>, outcome: Removal, event: { type: string } & Record<string, unknown>,
): Promise<Removal> {
  const batch = writeBatch(getFirestore());
  for (const ref of refs) {
    if (outcome === 'archived') batch.update(ref, { archived: true });
    else batch.delete(ref);
  }
  logActivity(batch, ctx, { ...event, outcome });
  await batch.commit();
  return outcome;
}

const outcomeFor = (portfolio: Portfolio, unitIds: string[]): Removal => (hasHistory(portfolio, unitIds) ? 'archived' : 'deleted');

export async function removeUnit(ctx: CommandContext, portfolio: Portfolio, unitId: string, today: PakistanDate): Promise<Removal> {
  if (!portfolio.units.some((u) => u.id === unitId)) throw new PlaceError('not-found');
  if (isLeased(portfolio, [unitId], today)) throw new PlaceError('unit-leased');
  return removeAll(ctx, [doc(col(ctx, 'units'), unitId)], outcomeFor(portfolio, [unitId]), { type: 'unitRemoved', unitId });
}

export async function removeProperty(ctx: CommandContext, portfolio: Portfolio, propertyId: string, today: PakistanDate): Promise<Removal> {
  if (!portfolio.properties.some((p) => p.id === propertyId)) throw new PlaceError('not-found');
  const unitIds = portfolio.units.filter((u) => u.propertyId === propertyId).map((u) => u.id);
  if (isLeased(portfolio, unitIds, today)) throw new PlaceError('unit-leased');
  const refs = [...unitIds.map((id) => doc(col(ctx, 'units'), id)), doc(col(ctx, 'properties'), propertyId)];
  return removeAll(ctx, refs, outcomeFor(portfolio, unitIds), { type: 'propertyRemoved', propertyId });
}
