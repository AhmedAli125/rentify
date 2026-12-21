/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { emptyPortfolio, type Portfolio } from '../domain/portfolio';
import { pakistanDate } from '../platform/clock';
import { deleteCharge } from './chargeCommands';
import { deleteLease, RestoreError, restoreRecord } from './restoreCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const lease = (deleted = false) => ({
  id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: null, rentPeriods: [], advanceAgreed: money(0), deleted,
});
const charge = (deleted = false) =>
  ({ id: 'l1_2026-01', leaseId: 'l1', month: '2026-01', kind: 'rent' as const, proposedAmount: money(100), amount: money(100), deleted });
const payment = (deleted = false) => ({
  id: 'pay1', leaseId: 'l1', target: 'advance' as const, chargeId: null, amount: money(100), method: 'cash' as const,
  dateReceived: pakistanDate('2026-01-02'), note: '', recordedBy: 'uid-1', deleted,
});
const portfolio = (p: Partial<Portfolio>): Portfolio => ({ ...emptyPortfolio, ...p });
const activity = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);

beforeEach(() => {
  fake.reset();
  fake.docs.set(`${base}/leases/l1`, { startDate: '2026-01-01', deleted: true, rentPeriods: [] });
  fake.docs.set(`${base}/charges/l1_2026-01`, { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 100, deleted: true });
  fake.docs.set(`${base}/payments/pay1`, { leaseId: 'l1', amount: 100, deleted: true });
});

describe('restoreRecord', () => {
  it.each([
    ['payment', 'pay1', 'payments', portfolio({ leases: [lease()], payments: [payment(true)] })],
    ['charge', 'l1_2026-01', 'charges', portfolio({ leases: [lease()], charges: [charge(true)] })],
    ['lease', 'l1', 'leases', portfolio({ leases: [lease(true)] })],
  ] as const)('restores a deleted %s and records who did it, in one batch', async (kind, id, col, p) => {
    await restoreRecord({ ...ctx, uid: 'uid-2' }, p, { kind, id });

    expect(fake.docs.get(`${base}/${col}/${id}`)).toMatchObject({ deleted: false });
    expect(activity()).toEqual([expect.objectContaining({ type: 'recordRestored', by: 'uid-2', kind, recordId: id, at: 'SERVER_TS' })]);
    expect(fake.calls.filter((c) => c === 'commit')).toHaveLength(1);
  });

  it('refuses to restore a lease whose unit another lease now holds, and writes nothing', async () => {
    const other = { ...lease(), id: 'l2' };
    const p = portfolio({ leases: [lease(true), other] });

    await expect(restoreRecord(ctx, p, { kind: 'lease', id: 'l1' })).rejects.toMatchObject({ code: 'unit-occupied' });
    expect(fake.docs.get(`${base}/leases/l1`)).toMatchObject({ deleted: true });
    expect(activity()).toEqual([]);
  });

  it('restores a lease whose tenancy ended before the other began', async () => {
    const old = { ...lease(true), endDate: pakistanDate('2026-01-31') };
    const next = { ...lease(), id: 'l2', startDate: pakistanDate('2026-02-01') };

    await restoreRecord(ctx, portfolio({ leases: [old, next] }), { kind: 'lease', id: 'l1' });

    expect(fake.docs.get(`${base}/leases/l1`)).toMatchObject({ deleted: false });
  });

  it('refuses a record that is not deleted, or does not exist', async () => {
    await expect(restoreRecord(ctx, portfolio({ leases: [lease()], payments: [payment(false)] }), { kind: 'payment', id: 'pay1' })).rejects.toMatchObject({ code: 'not-deleted' });
    await expect(restoreRecord(ctx, portfolio({}), { kind: 'payment', id: 'nope' })).rejects.toBeInstanceOf(RestoreError);
    expect(activity()).toEqual([]);
  });

  it('refuses to restore a payment or charge whose lease is still deleted', async () => {
    const p = portfolio({ leases: [lease(true)], payments: [payment(true)] });
    await expect(restoreRecord(ctx, p, { kind: 'payment', id: 'pay1' })).rejects.toMatchObject({ code: 'lease-deleted' });
  });
});

describe('deleteCharge / deleteLease', () => {
  it('soft-delete: the document stays, flagged, with an activity record', async () => {
    fake.docs.set(`${base}/charges/l1_2026-01`, { leaseId: 'l1', month: '2026-01', proposedAmount: 100, deleted: false });
    fake.docs.set(`${base}/leases/l1`, { startDate: '2026-01-01', deleted: false });
    await deleteCharge(ctx, 'l1_2026-01');
    await deleteLease(ctx, 'l1');

    expect(fake.docs.get(`${base}/charges/l1_2026-01`)).toMatchObject({ deleted: true, proposedAmount: 100 });
    expect(fake.docs.get(`${base}/leases/l1`)).toMatchObject({ deleted: true });
    expect(activity()).toEqual([
      expect.objectContaining({ type: 'chargeDeleted', by: 'uid-1', chargeId: 'l1_2026-01' }),
      expect.objectContaining({ type: 'leaseDeleted', by: 'uid-1', leaseId: 'l1' }),
    ]);
  });
});
