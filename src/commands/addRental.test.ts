/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { emptyPortfolio, type Portfolio } from '../domain/portfolio';
import { money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { addRental, addUnit, RentalError, type AddRentalInput } from './rentalCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const input = (over: Partial<AddRentalInput> = {}): AddRentalInput => ({
  place: { kind: 'new', address: '12 Garden Road' },
  tenant: { name: 'Bilal', phone: '0300-1234567' },
  rent: money(30000),
  advanceAgreed: money(60000),
  startDate: pakistanDate('2026-01-10'),
  ...over,
});
const inCollection = (name: string) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/${name}/`));

beforeEach(() => fake.reset());

// What the store would hold after a read-back of the fake.
function readBack(): Portfolio {
  const all = (n: string) => inCollection(n).map(([k, d]) => ({ id: k.split('/').pop()!, ...d }));
  return { properties: all('properties'), units: all('units'), tenants: all('tenants'), leases: all('leases') } as Portfolio;
}

describe('addRental', () => {
  it('creates Property, hidden Unit, Tenant and Lease in a single batch, with an activity record', async () => {
    const leaseId = await addRental(ctx, emptyPortfolio, input());

    expect(fake.calls.filter((c) => c === 'commit')).toHaveLength(1);
    const p = readBack();
    expect(p.properties).toHaveLength(1);
    expect(p.properties[0].address).toBe('12 Garden Road');
    expect(p.units).toHaveLength(1);
    expect(p.units[0]).toMatchObject({ propertyId: p.properties[0].id, implicit: true });
    expect(p.tenants[0]).toMatchObject({ name: 'Bilal', phone: '0300-1234567', cnic: '', alternateContact: '', notes: '' });
    expect(p.leases[0]).toMatchObject({
      id: leaseId,
      tenantId: p.tenants[0].id,
      unitIds: [p.units[0].id],
      startDate: '2026-01-10',
      endDate: null,
      advanceAgreed: 60000,
      deleted: false,
      rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }],
    });
    expect(inCollection('activity').map(([, d]) => d)).toEqual([expect.objectContaining({ type: 'rentalAdded', by: 'uid-1', leaseId })]);
  });

  it('stores the optional tenant details', async () => {
    await addRental(ctx, emptyPortfolio, input({ tenant: { name: 'Bilal', phone: '1', cnic: '35202-1', alternateContact: 'Wife 0301', notes: 'Pays by cash' } }));
    expect(readBack().tenants[0]).toMatchObject({ cnic: '35202-1', alternateContact: 'Wife 0301', notes: 'Pays by cash' });
  });

  it('puts a lease over several units of an existing property at one combined rent', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const first = readBack();
    const propertyId = first.properties[0].id;
    await addUnit(ctx, first, { propertyId, name: 'Upper' });
    const second = readBack();
    const [u1, u2] = second.units.map((u) => u.id);
    // free the first unit by ending its lease, then rent both together
    const ended = { ...second, leases: second.leases.map((l) => ({ ...l, endDate: pakistanDate('2026-01-05') })) };

    const id = await addRental(ctx, ended, input({ place: { kind: 'existing', unitIds: [u1, u2] }, tenant: { name: 'Shopkeeper', phone: '2' }, rent: money(50000) }));

    const lease = readBack().leases.find((l) => l.id === id)!;
    expect(lease.unitIds).toEqual([u1, u2]);
    expect(lease.rentPeriods).toEqual([{ effectiveFrom: '2026-01', amount: 50000 }]);
  });

  it('refuses a second active lease on a unit and writes nothing', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const p = readBack();
    const writes = fake.docs.size;

    await expect(
      addRental(ctx, p, input({ place: { kind: 'existing', unitIds: [p.units[0].id] }, tenant: { name: 'Other', phone: '3' } })),
    ).rejects.toMatchObject({ code: 'unit-occupied' });
    expect(fake.docs.size).toBe(writes);
  });

  it('allows a new lease on a unit whose earlier lease has ended', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const p = readBack();
    const ended = { ...p, leases: p.leases.map((l) => ({ ...l, endDate: pakistanDate('2026-01-09') })) };

    await expect(
      addRental(ctx, ended, input({ place: { kind: 'existing', unitIds: [p.units[0].id] }, tenant: { name: 'Next', phone: '3' } })),
    ).resolves.toBeTruthy();
  });

  it('judges occupancy as of the new lease start: a lease still running that day blocks it', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const p = readBack();
    const endsOn = (date: string) => ({ ...p, leases: p.leases.map((l) => ({ ...l, endDate: pakistanDate(date) })) });
    const again = (portfolio: Portfolio) => addRental(ctx, portfolio, input({ place: { kind: 'existing', unitIds: [p.units[0].id] }, tenant: { name: 'Next', phone: '3' } }));

    await expect(again(endsOn('2026-01-10'))).rejects.toMatchObject({ code: 'unit-occupied' }); // runs through its end date
    await expect(again(endsOn('2026-01-09'))).resolves.toBeTruthy();
  });

  it('reuses an existing tenant record instead of creating a second one', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const p = readBack();
    const ended = { ...p, leases: p.leases.map((l) => ({ ...l, endDate: pakistanDate('2026-01-09') })) };

    const id = await addRental(ctx, ended, input({ place: { kind: 'existing', unitIds: [p.units[0].id] }, tenant: { existingId: p.tenants[0].id } }));

    const after = readBack();
    expect(after.tenants).toHaveLength(1);
    expect(after.leases.find((l) => l.id === id)!.tenantId).toBe(p.tenants[0].id);
  });

  it('refuses an existing tenant that is not in the portfolio', async () => {
    await expect(addRental(ctx, emptyPortfolio, input({ tenant: { existingId: 'nobody' } }))).rejects.toMatchObject({ code: 'tenant-not-found' });
    expect(fake.docs.size).toBe(0);
  });

  it.each([
    ['address-required', { place: { kind: 'new', address: '  ' } }],
    ['tenant-name-required', { tenant: { name: '', phone: '1' } }],
    ['rent-required', { rent: money(0) }],
    ['no-units', { place: { kind: 'existing', unitIds: [] } }],
  ] as const)('refuses impossible input: %s', async (code, over) => {
    await expect(addRental(ctx, emptyPortfolio, input(over as Partial<AddRentalInput>))).rejects.toEqual(new RentalError(code));
    expect(fake.docs.size).toBe(0);
  });
});

describe('addUnit', () => {
  it('adds a named unit to a property, leaving the silent unit in place', async () => {
    await addRental(ctx, emptyPortfolio, input());
    const p = readBack();

    await addUnit(ctx, p, { propertyId: p.properties[0].id, name: 'Upper' });

    expect(readBack().units.map((u) => [u.name, u.implicit])).toEqual(expect.arrayContaining([['', true], ['Upper', false]]));
  });
});
