/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { emptyPortfolio, type Portfolio } from '../domain/portfolio';
import { money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { recordPayment } from './paymentCommands';
import { generateRentCharges } from './chargeCommands';
import { endLease, LeaseError } from './leaseCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const d = pakistanDate;

beforeEach(() => {
  fake.reset();
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: null,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], advanceAgreed: 60000, deleted: false,
  });
  for (const m of ['2026-01', '2026-02', '2026-03']) {
    fake.docs.set(`${base}/charges/l1_${m}`, { leaseId: 'l1', month: m, kind: 'rent', proposedAmount: 30000, deleted: false });
  }
});

function readBack(): Portfolio {
  const all = (n: string) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/${n}/`)).map(([k, x]) => ({ id: k.split('/').pop()!, ...x }));
  const charges = all('charges').map((c) => { const x = c as unknown as { amountOverride?: number; revisedProposal?: number; proposedAmount: number }; const proposedAmount = x.revisedProposal ?? x.proposedAmount; return { ...c, proposedAmount, amount: x.amountOverride ?? proposedAmount }; });
  return { ...emptyPortfolio, units: all('units'), tenants: all('tenants'), leases: all('leases'), charges, payments: all('payments') } as unknown as Portfolio;
}
const stored = (path: string) => fake.docs.get(`${base}/${path}`)!;

describe('endLease', () => {
  it('sets the end date and deletes nothing', async () => {
    const before = fake.docs.size;
    await endLease(ctx, readBack(), 'l1', d('2026-02-14'), d('2026-02-15'));
    expect(stored('leases/l1')).toMatchObject({ endDate: '2026-02-14', deleted: false, tenantId: 't1' });
    expect(stored('tenants/t1')).toEqual({ name: 'Bilal' });
    expect([...fake.docs.keys()].filter((k) => !k.includes('/activity/')).length).toBe(before);
  });

  it('proposes the final month prorated by days and keeps a typed amount', async () => {
    fake.docs.set(`${base}/charges/l1_2026-02`, { leaseId: 'l1', month: '2026-02', kind: 'rent', proposedAmount: 30000, amountOverride: 18000 });
    await endLease(ctx, readBack(), 'l1', d('2026-02-14'), d('2026-02-15'));
    expect(stored('charges/l1_2026-02')).toMatchObject({ revisedProposal: 15000, amountOverride: 18000 });
  });

  it('a stale device generating the month afterwards cannot undo the proration', async () => {
    await endLease(ctx, readBack(), 'l1', d('2026-02-14'), d('2026-02-15'));
    // Another device, offline since before the lease ended, still believes the lease is open-ended.
    const stale = { ...readBack(), charges: [] };
    await generateRentCharges(ctx, stale, d('2026-03-05'));

    const x = stored('charges/l1_2026-02');
    expect(x.revisedProposal ?? x.proposedAmount).toBe(15000);
  });

  it('soft-deletes rent charges generated for months after the lease ends, never hard-deletes', async () => {
    await endLease(ctx, readBack(), 'l1', d('2026-02-14'), d('2026-03-05'));
    expect(stored('charges/l1_2026-03')).toMatchObject({ deleted: true });
    expect(stored('charges/l1_2026-01').deleted).toBe(false);
  });

  it('warns with the arrears amount instead of refusing', async () => {
    const res = await endLease(ctx, readBack(), 'l1', d('2026-02-28'), d('2026-02-28'));
    expect(res.arrears).toBe(60000);
    expect(stored('leases/l1').endDate).toBe('2026-02-28');
  });

  it('records no arrears warning when paid up', async () => {
    for (const m of ['2026-01', '2026-02']) {
      await recordPayment(ctx, readBack(), { leaseId: 'l1', target: { kind: 'charge', chargeId: `l1_${m}` }, amount: money(30000), method: 'cash', note: '' }, d('2026-02-20'));
    }
    expect((await endLease(ctx, readBack(), 'l1', d('2026-02-28'), d('2026-02-28'))).arrears).toBe(0);
  });

  it('writes an activity record and creates no settlement', async () => {
    await endLease(ctx, readBack(), 'l1', d('2026-02-14'), d('2026-02-15'));
    const acts = [...fake.docs.entries()].filter(([k]) => k.includes('/activity/')).map(([, x]) => x);
    expect(acts).toEqual([expect.objectContaining({ type: 'leaseEnded', by: 'uid-1', leaseId: 'l1', endDate: '2026-02-14' })]);
    expect([...fake.docs.keys()].some((k) => k.includes('/settlements/'))).toBe(false);
  });

  it('still accepts a payment on the ended lease, so arrears paid later are captured', async () => {
    await endLease(ctx, readBack(), 'l1', d('2026-02-28'), d('2026-02-28'));
    await recordPayment(ctx, readBack(), { leaseId: 'l1', target: { kind: 'charge', chargeId: 'l1_2026-01' }, amount: money(30000), method: 'cash', note: '' }, d('2026-04-20'));
    expect([...fake.docs.keys()].filter((k) => k.includes('/payments/'))).toHaveLength(1);
  });

  it.each([
    ['end-before-start', '2025-12-31'],
    ['end-not-earlier', '2026-06-01'],
  ] as const)('refuses an impossible end: %s', async (code, date) => {
    fake.docs.set(`${base}/leases/l1`, { ...stored('leases/l1'), endDate: '2026-05-31' });
    await expect(endLease(ctx, readBack(), 'l1', d(date), d('2026-02-15'))).rejects.toEqual(new LeaseError(code));
  });

  it('refuses a lease that has already ended or is not there', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...stored('leases/l1'), endDate: '2026-01-31' });
    await expect(endLease(ctx, readBack(), 'l1', d('2026-01-20'), d('2026-02-15'))).rejects.toEqual(new LeaseError('already-ended'));
    await expect(endLease(ctx, readBack(), 'nope', d('2026-01-20'), d('2026-02-15'))).rejects.toEqual(new LeaseError('lease-not-found'));
  });

  it('ending early moves a term end earlier; the lease runs until the last day of the lease', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...stored('leases/l1'), endDate: '2026-12-31' });
    await endLease(ctx, readBack(), 'l1', d('2026-03-20'), d('2026-03-01'));
    expect(stored('leases/l1').endDate).toBe('2026-03-20');
  });
});
