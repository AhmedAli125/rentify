/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { emptyPortfolio } from '../domain/portfolio';
import { money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { setAdvanceNonRefundable } from './advanceCommands';
import { addRental } from './rentalCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const acts = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);

beforeEach(() => {
  fake.reset();
  fake.docs.set(`${base}/leases/l1`, { advanceAgreed: 60000, deleted: false });
});

describe('setAdvanceNonRefundable', () => {
  it('flags the lease and logs who did it, changing nothing else', async () => {
    await setAdvanceNonRefundable(ctx, 'l1', true);
    expect(fake.docs.get(`${base}/leases/l1`)).toEqual({ advanceAgreed: 60000, deleted: false, advanceNonRefundable: true });
    expect(acts()).toEqual([expect.objectContaining({ type: 'advanceRefundabilityChanged', by: 'uid-1', leaseId: 'l1', nonRefundable: true })]);
  });

  it('can be cleared again', async () => {
    await setAdvanceNonRefundable(ctx, 'l1', true);
    await setAdvanceNonRefundable(ctx, 'l1', false);
    expect(fake.docs.get(`${base}/leases/l1`)!.advanceNonRefundable).toBe(false);
  });
});

describe('addRental with a non-refundable advance', () => {
  const input = {
    place: { kind: 'new', address: 'x' } as const, tenant: { name: 'B', phone: '1' }, rent: money(1000), advanceAgreed: money(5000), startDate: pakistanDate('2026-01-10'),
  };
  it('stores the flag only when set', async () => {
    const a = await addRental(ctx, emptyPortfolio, { ...input, advanceNonRefundable: true });
    const b = await addRental(ctx, emptyPortfolio, input);
    expect(fake.docs.get(`${base}/leases/${a}`)!.advanceNonRefundable).toBe(true);
    expect(fake.docs.get(`${base}/leases/${b}`)!.advanceNonRefundable).toBe(false);
  });
});
