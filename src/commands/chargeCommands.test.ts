/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { emptyPortfolio, type Portfolio } from '../domain/portfolio';
import { pakistanDate } from '../platform/clock';
import { generateRentCharges, overwriteChargeAmount, ChargeError } from './chargeCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const charges = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/charges/`));
const chargeIds = () => charges().map(([k]) => k.split('/').pop());

const withLease = (startDate: string, charges: Array<{ id: string }> = []): Portfolio =>
  ({
    ...emptyPortfolio,
    leases: [
      {
        id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate(startDate), endDate: null,
        rentPeriods: [{ effectiveFrom: startDate.slice(0, 7), amount: money(30000) }], advanceAgreed: money(0), deleted: false,
      },
    ],
    charges,
  }) as Portfolio;

beforeEach(() => fake.reset());

describe('generateRentCharges', () => {
  it('writes the missing charges under deterministic ids in one batch, prorating the first', async () => {
    await generateRentCharges(ctx, withLease('2026-01-10'), pakistanDate('2026-02-01'));

    expect(chargeIds()).toEqual(['l1_2026-01', 'l1_2026-02']);
    expect(fake.docs.get(`${base}/charges/l1_2026-01`)).toMatchObject({ leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 21290 });
    expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ proposedAmount: 30000 });
    expect(fake.calls.filter((c) => c === 'commit')).toHaveLength(1);
  });

  it('writes nothing when nothing is missing (a month with no active lease, or already generated)', async () => {
    await generateRentCharges(ctx, withLease('2026-03-01'), pakistanDate('2026-02-01'));
    await generateRentCharges(ctx, withLease('2026-01-01', [{ id: 'l1_2026-01' }]), pakistanDate('2026-01-31'));
    expect(fake.calls).not.toContain('commit');
  });

  it('two devices generating the same month offline converge on one charge', async () => {
    const p = withLease('2026-01-01');
    await generateRentCharges(ctx, p, pakistanDate('2026-01-05'));
    await generateRentCharges({ ...ctx, uid: 'uid-2' }, p, pakistanDate('2026-01-05'));
    expect(chargeIds()).toEqual(['l1_2026-01']);
  });

  it("a late device's generation does not undo the landlord's typed amount or a soft-delete", async () => {
    const p = withLease('2026-01-01');
    await generateRentCharges(ctx, p, pakistanDate('2026-01-05'));
    await overwriteChargeAmount(ctx, 'l1_2026-01', money(25000));
    fake.docs.set(`${base}/charges/l1_2026-01`, { ...fake.docs.get(`${base}/charges/l1_2026-01`), deleted: true });

    await generateRentCharges({ ...ctx, uid: 'uid-2' }, p, pakistanDate('2026-01-05'));

    expect(fake.docs.get(`${base}/charges/l1_2026-01`)).toMatchObject({ amountOverride: 25000, deleted: true, proposedAmount: 30000 });
  });
});

describe('overwriteChargeAmount', () => {
  it('records the typed figure and an activity record, leaving the proposal intact', async () => {
    await generateRentCharges(ctx, withLease('2026-01-10'), pakistanDate('2026-01-31'));
    await overwriteChargeAmount(ctx, 'l1_2026-01', money(20000));

    expect(fake.docs.get(`${base}/charges/l1_2026-01`)).toMatchObject({ proposedAmount: 21290, amountOverride: 20000 });
    const activity = [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);
    expect(activity).toEqual([expect.objectContaining({ type: 'chargeAmountSet', by: 'uid-1', chargeId: 'l1_2026-01' })]);
  });

  it('refuses a negative figure', async () => {
    await expect(overwriteChargeAmount(ctx, 'l1_2026-01', money(-1))).rejects.toBeInstanceOf(ChargeError);
  });
});
