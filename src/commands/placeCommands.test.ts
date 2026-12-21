/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { emptyPortfolio, type Portfolio } from '../domain/portfolio';
import { pakistanDate } from '../platform/clock';
import { PlaceError, removeProperty, removeUnit } from './placeCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const d = pakistanDate;
const today = d('2026-06-01');

beforeEach(() => {
  fake.reset();
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/units/u2`, { propertyId: 'pr1', name: 'Upper', implicit: false });
});
const lease = (over: Record<string, unknown>) => ({ tenantId: 't', unitIds: ['u1'], startDate: '2026-01-01', endDate: null, rentPeriods: [], advanceAgreed: 0, deleted: false, ...over });
function readBack(): Portfolio {
  const all = (n: string) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/${n}/`)).map(([k, x]) => ({ id: k.split('/').pop()!, ...x }));
  return { ...emptyPortfolio, properties: all('properties'), units: all('units'), leases: all('leases') } as unknown as Portfolio;
}

describe('removeUnit', () => {
  it('refuses a unit that is currently leased and changes nothing', async () => {
    fake.docs.set(`${base}/leases/l1`, lease({}));
    const snapshot = JSON.stringify([...fake.docs]);
    await expect(removeUnit(ctx, readBack(), 'u1', today)).rejects.toEqual(new PlaceError('unit-leased'));
    expect(JSON.stringify([...fake.docs])).toBe(snapshot);
  });

  it('hard-deletes a unit that never carried anything', async () => {
    expect(await removeUnit(ctx, readBack(), 'u2', today)).toBe('deleted');
    expect(fake.docs.has(`${base}/units/u2`)).toBe(false);
  });

  it('archives, never deletes, a unit with history, even a soft-deleted lease', async () => {
    fake.docs.set(`${base}/leases/l1`, lease({ endDate: '2026-03-31' }));
    fake.docs.set(`${base}/leases/l2`, lease({ unitIds: ['u2'], deleted: true }));
    expect(await removeUnit(ctx, readBack(), 'u1', today)).toBe('archived');
    expect(await removeUnit(ctx, readBack(), 'u2', today)).toBe('archived');
    expect(fake.docs.get(`${base}/units/u1`)).toMatchObject({ archived: true });
    expect(fake.docs.get(`${base}/units/u2`)).toMatchObject({ archived: true });
  });

  it('records the action in the activity feed', async () => {
    await removeUnit(ctx, readBack(), 'u2', today);
    expect([...fake.docs.entries()].filter(([k]) => k.includes('/activity/')).map(([, x]) => x)).toEqual([expect.objectContaining({ type: 'unitRemoved', by: 'uid-1', unitId: 'u2' })]);
  });
});

describe('removeProperty', () => {
  it('refuses while any of its units is leased', async () => {
    fake.docs.set(`${base}/leases/l1`, lease({ unitIds: ['u2'] }));
    await expect(removeProperty(ctx, readBack(), 'pr1', today)).rejects.toEqual(new PlaceError('unit-leased'));
  });

  it('hard-deletes a property and its units when none carries history', async () => {
    expect(await removeProperty(ctx, readBack(), 'pr1', today)).toBe('deleted');
    expect([...fake.docs.keys()].filter((k) => k.includes('/units/') || k.includes('/properties/'))).toEqual([]);
  });

  it('archives the property and its units when any carries history', async () => {
    fake.docs.set(`${base}/leases/l1`, lease({ endDate: '2026-03-31' }));
    expect(await removeProperty(ctx, readBack(), 'pr1', today)).toBe('archived');
    expect(fake.docs.get(`${base}/properties/pr1`)).toMatchObject({ archived: true, address: '12 Garden Road' });
    expect(fake.docs.get(`${base}/units/u1`)).toMatchObject({ archived: true });
    expect(fake.docs.get(`${base}/units/u2`)).toMatchObject({ archived: true });
  });
});
