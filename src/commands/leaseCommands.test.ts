/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { emptyPortfolio, type Lease, type Portfolio } from '../domain/portfolio';
import { pakistanDate } from '../platform/clock';
import { generateRentCharges } from './chargeCommands';
import { extendLease, LeaseError, raiseRent, setExpectedPayDayOverride } from './leaseCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';

const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: null,
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }], advanceAgreed: money(0), deleted: false, ...over,
});

// Stores the lease as the add-rental command does, then reads the portfolio back as the store would.
function seed(l: Lease) {
  const { id, ...data } = l;
  fake.docs.set(`${base}/leases/${id}`, data);
}
function readBack(): Portfolio {
  const leases = [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/leases/`)).map(([k, d]) => ({ id: k.split('/').pop()!, ...d }));
  const rows = (name: string) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/${name}/`)).map(([k, d]) => ({ id: k.split('/').pop()!, ...d }));
  const charges = rows('charges').map((raw) => {
    const c = raw as unknown as { revisedProposal?: number; proposedAmount: number; amountOverride?: number; deleted?: boolean };
    const proposedAmount = c.revisedProposal ?? c.proposedAmount;
    return { ...raw, proposedAmount, amount: c.amountOverride ?? proposedAmount, deleted: c.deleted === true };
  });
  const payments = rows('payments').map((x) => ({ ...x, deleted: (x as { deleted?: boolean }).deleted === true }));
  return { ...emptyPortfolio, leases, charges, payments } as unknown as Portfolio;
}
const amountOf = (month: string) => {
  const c = fake.docs.get(`${base}/charges/l1_${month}`) as unknown as { proposedAmount: number; revisedProposal?: number };
  return c.revisedProposal ?? c.proposedAmount;
};
// What stands for the month: a typed amount over the proposal.
const effective = (month: string) => (fake.docs.get(`${base}/charges/l1_${month}`) as unknown as { amountOverride?: number }).amountOverride ?? amountOf(month);

beforeEach(() => fake.reset());

describe('raiseRent', () => {
  it('appends a period and leaves the existing one untouched', async () => {
    seed(lease());
    await raiseRent(ctx, lease(), { effectiveFrom: '2026-04', amount: money(35000) }, readBack());
    expect(fake.docs.get(`${base}/leases/l1`)!.rentPeriods).toEqual([
      { effectiveFrom: '2026-01', amount: 30000 },
      { effectiveFrom: '2026-04', amount: 35000 },
    ]);
  });

  it('records one activity entry', async () => {
    seed(lease());
    await raiseRent(ctx, lease(), { effectiveFrom: '2026-04', amount: money(35000) }, readBack());
    const acts = [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);
    expect(acts).toEqual([expect.objectContaining({ type: 'rentRaised', by: 'uid-1', leaseId: 'l1', effectiveFrom: '2026-04', amount: 35000 })]);
  });

  it('mid-lease: earlier charges keep their amounts, later ones use the new rent', async () => {
    seed(lease());
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-03-05'));
    await raiseRent(ctx, lease(), { effectiveFrom: '2026-05', amount: money(35000) }, readBack());
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-06-02'));

    expect(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'].map(amountOf)).toEqual([30000, 30000, 30000, 30000, 35000, 35000]);
  });

  it('an increase effective for an already-generated month re-proposes that charge, and reports it', async () => {
    seed(lease());
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-03-05'));
    const res = await raiseRent(ctx, lease(), { effectiveFrom: '2026-03', amount: money(35000) }, readBack());
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-03-06'));

    expect(effective('2026-03')).toBe(35000);
    expect(effective('2026-02')).toBe(30000);
    expect(res).toEqual({ revised: ['2026-03'], kept: [] });
  });

  it('keeps a month the landlord typed over or that already has a payment against it, and says so', async () => {
    seed(lease());
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-04-05'));
    fake.docs.set(`${base}/charges/l1_2026-03`, { ...fake.docs.get(`${base}/charges/l1_2026-03`)!, amountOverride: 28000 });
    fake.docs.set(`${base}/payments/pay1`, { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-04', amount: 100, deleted: false });
    const res = await raiseRent(ctx, lease(), { effectiveFrom: '2026-03', amount: money(35000) }, readBack());

    expect(res).toEqual({ revised: [], kept: ['2026-03', '2026-04'] });
    expect(effective('2026-03')).toBe(28000);
    expect(effective('2026-04')).toBe(30000);
  });

  it('refuses impossible increases: non-positive amount, before the lease starts, not after the latest period', async () => {
    seed(lease({ rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }, { effectiveFrom: '2026-04', amount: money(32000) }] }));
    const l = readBack().leases[0];
    await expect(raiseRent(ctx, l, { effectiveFrom: '2026-06', amount: money(0) }, readBack())).rejects.toMatchObject({ code: 'rent-required' });
    await expect(raiseRent(ctx, l, { effectiveFrom: '2025-12', amount: money(40000) }, readBack())).rejects.toMatchObject({ code: 'before-lease-start' });
    await expect(raiseRent(ctx, l, { effectiveFrom: '2026-04', amount: money(40000) }, readBack())).rejects.toBeInstanceOf(LeaseError);
    await expect(raiseRent(ctx, l, { effectiveFrom: '2026-03', amount: money(40000) }, readBack())).rejects.toMatchObject({ code: 'not-after-latest-period' });
    expect(fake.docs.get(`${base}/leases/l1`)!.rentPeriods).toHaveLength(2);
  });

  it('allows a decrease (negotiated rent is legitimate)', async () => {
    seed(lease());
    await expect(raiseRent(ctx, lease(), { effectiveFrom: '2026-04', amount: money(25000) }, readBack())).resolves.toEqual({ revised: [], kept: [] });
  });

  it('two devices raising offline both land, and the later effective month wins', async () => {
    seed(lease());
    await raiseRent(ctx, lease(), { effectiveFrom: '2026-06', amount: money(36000) }, readBack());
    await raiseRent(ctx, lease(), { effectiveFrom: '2026-04', amount: money(33000) }, readBack()); // stale view of the lease
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-07-01'));
    expect(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07'].map(amountOf)).toEqual([30000, 33000, 33000, 36000, 36000]);
  });
});

describe('extendLease (renewal)', () => {
  it('moves the end date on the same lease; charges continue on the same ledger', async () => {
    seed(lease({ endDate: pakistanDate('2026-03-31') }));
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-06-01'));
    expect(Object.keys(Object.fromEntries(fake.docs)).filter((k) => k.includes('/charges/'))).toHaveLength(3);

    await extendLease(ctx, readBack().leases[0], pakistanDate('2026-12-31'));
    await generateRentCharges(ctx, readBack(), pakistanDate('2026-06-01'));

    expect(fake.docs.get(`${base}/leases/l1`)!.endDate).toBe('2026-12-31');
    expect([...fake.docs.keys()].filter((k) => k.includes('/leases/'))).toHaveLength(1);
    expect([...fake.docs.keys()].filter((k) => k.includes('/charges/')).sort().pop()).toBe(`${base}/charges/l1_2026-06`);
  });

  it('refuses an end date that is not later than the current one, or an open-ended lease', async () => {
    seed(lease({ endDate: pakistanDate('2026-03-31') }));
    await expect(extendLease(ctx, lease({ endDate: pakistanDate('2026-03-31') }), pakistanDate('2026-03-31'))).rejects.toMatchObject({ code: 'end-not-later' });
    await expect(extendLease(ctx, lease(), pakistanDate('2026-12-31'))).rejects.toMatchObject({ code: 'no-end-date' });
  });
});

describe('setExpectedPayDayOverride', () => {
  const acts = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);

  it('persists the landlord override and records one activity entry', async () => {
    seed(lease());
    await setExpectedPayDayOverride(ctx, lease(), 10);
    expect(fake.docs.get(`${base}/leases/l1`)!.expectedPayDayOverride).toBe(10);
    expect(acts()).toEqual([expect.objectContaining({ type: 'expectedPayDaySet', by: 'uid-1', leaseId: 'l1', day: 10 })]);
  });

  it('null clears the override', async () => {
    seed(lease({ expectedPayDayOverride: 10 }));
    await setExpectedPayDayOverride(ctx, lease({ expectedPayDayOverride: 10 }), null);
    expect(fake.docs.get(`${base}/leases/l1`)!.expectedPayDayOverride).toBeNull();
  });

  it.each([0, 16, 5.5, -1])('refuses %s: not a day of the rent window', async (day) => {
    seed(lease());
    await expect(setExpectedPayDayOverride(ctx, lease(), day)).rejects.toMatchObject({ code: 'day-outside-window' });
    expect(acts()).toEqual([]);
  });
});
