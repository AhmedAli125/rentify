import { money } from '../money';
import { emptyPortfolio, type Portfolio } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { orderFeed, restorableTarget, toActivityEvent } from './feed';

const ev = (id: string, raw: Record<string, unknown>) => toActivityEvent({ id, by: 'u1', ...raw });

describe('orderFeed', () => {
  it('lists newest first, with not-yet-synced local writes (no server time) on top', () => {
    const feed = orderFeed([
      ev('a', { type: 'rentalAdded', at: { toMillis: () => 100 } }),
      ev('b', { type: 'rentalAdded', at: null }),
      ev('c', { type: 'rentalAdded', at: { toMillis: () => 300 } }),
    ]);
    expect(feed.map((e) => e.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('restorableTarget', () => {
  const lease = (deleted: boolean) => ({
    id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: null, rentPeriods: [], advanceAgreed: money(0), deleted,
  });
  const withLease = (deleted: boolean): Portfolio => ({ ...emptyPortfolio, leases: [lease(deleted)] });

  it('offers restore for a deletion event whose record is still deleted', () => {
    const e = ev('d', { type: 'leaseDeleted', at: { toMillis: () => 5 }, leaseId: 'l1' });
    expect(restorableTarget(e, withLease(true), [e])).toEqual({ kind: 'lease', id: 'l1' });
    expect(restorableTarget(e, withLease(false), [e])).toBeNull();
  });

  it('only the latest deletion of a record is restorable', () => {
    const first = ev('d1', { type: 'leaseDeleted', at: { toMillis: () => 5 }, leaseId: 'l1' });
    const second = ev('d2', { type: 'leaseDeleted', at: { toMillis: () => 9 }, leaseId: 'l1' });
    const feed = orderFeed([first, second]);
    expect(restorableTarget(first, withLease(true), feed)).toBeNull();
    expect(restorableTarget(second, withLease(true), feed)).toEqual({ kind: 'lease', id: 'l1' });
  });

  it('other events are never restorable', () => {
    const e = ev('x', { type: 'paymentRecorded', paymentId: 'p', at: null });
    expect(restorableTarget(e, emptyPortfolio, [e])).toBeNull();
  });
});
