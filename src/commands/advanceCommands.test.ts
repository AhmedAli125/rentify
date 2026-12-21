/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { emptyPortfolio, type Charge, type Payment, type Portfolio } from '../domain/portfolio';
import { money, type Money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { adjustFromAdvance, AdvanceAdjustmentError, setAdvanceNonRefundable } from './advanceCommands';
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

describe('adjustFromAdvance (ticket 13)', () => {
  const today = pakistanDate('2026-10-10');
  const charge = (month: string, amount = 30000): Charge =>
    ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted: false });
  const received = (amount: number): Payment =>
    ({ id: 'r1', leaseId: 'l1', target: 'advance', chargeId: null, amount: money(amount), method: 'cash', dateReceived: pakistanDate('2026-01-05'), note: '', recordedBy: 'u', deleted: false });
  const adjusted = (amount: number, chargeId: string): Payment =>
    ({ ...received(amount), id: `a${chargeId}`, target: 'charge', source: 'advance', chargeId, method: null });
  const portfolio = (payments: Payment[]): Portfolio => ({
    ...emptyPortfolio,
    leases: [{ id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: null, rentPeriods: [], advanceAgreed: money(90000), deleted: false }],
    charges: [charge('2026-09'), charge('2026-10')],
    payments,
  });
  const input = (amount: number, chargeId = 'l1_2026-10') => ({ leaseId: 'l1', chargeId, amount: money(amount) });
  const paymentDocs = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/payments/`));

  it('writes a charge payment sourced from the advance, plus an activity record, in one batch', async () => {
    const { id } = await adjustFromAdvance(ctx, portfolio([received(90000)]), { ...input(30000), note: 'last month' }, today);
    const doc = fake.docs.get(`${base}/payments/${id}`)!;
    expect(doc).toEqual({
      leaseId: 'l1', target: 'charge', source: 'advance', chargeId: 'l1_2026-10', amount: 30000, dateReceived: '2026-10-10',
      note: 'last month', recordedBy: 'uid-1', recordedAt: 'SERVER_TS', deleted: false,
    });
    expect(doc).not.toHaveProperty('method');
    expect(acts()).toEqual([expect.objectContaining({ type: 'advanceAdjusted', by: 'uid-1', paymentId: id, leaseId: 'l1', chargeId: 'l1_2026-10', amount: 30000 })]);
    expect(fake.calls.filter((c) => c === 'commit')).toHaveLength(1);
  });

  it('allows a partial adjustment, a full one, and exhausting the advance exactly', async () => {
    await expect(adjustFromAdvance(ctx, portfolio([received(60000)]), input(10000), today)).resolves.toMatchObject({ warnings: [] });
    await expect(adjustFromAdvance(ctx, portfolio([received(60000)]), input(30000), today)).resolves.toMatchObject({ warnings: [] });
    await expect(adjustFromAdvance(ctx, portfolio([received(60000), adjusted(30000, 'l1_2026-09')]), input(30000), today)).resolves.toMatchObject({ warnings: [] });
  });

  it('refuses more than the advance still held, and writes nothing', async () => {
    fake.reset();
    await expect(adjustFromAdvance(ctx, portfolio([received(60000), adjusted(30000, 'l1_2026-09')]), input(30001), today))
      .rejects.toMatchObject({ code: 'exceeds-advance' });
    expect(paymentDocs()).toHaveLength(0);
    expect(acts()).toHaveLength(0);
  });

  it('refuses when no advance is held at all', async () => {
    await expect(adjustFromAdvance(ctx, portfolio([]), input(1), today)).rejects.toBeInstanceOf(AdvanceAdjustmentError);
  });

  it('refuses a bad amount, a missing lease and a missing charge', async () => {
    const p = portfolio([received(90000)]);
    await expect(adjustFromAdvance(ctx, p, input(0), today)).rejects.toMatchObject({ code: 'amount-invalid' });
    await expect(adjustFromAdvance(ctx, p, { ...input(1), amount: 1.5 as Money }, today)).rejects.toMatchObject({ code: 'amount-invalid' });
    await expect(adjustFromAdvance(ctx, p, { ...input(1), leaseId: 'nope' }, today)).rejects.toMatchObject({ code: 'lease-not-found' });
    await expect(adjustFromAdvance(ctx, p, input(1, 'l1_2030-01'), today)).rejects.toMatchObject({ code: 'charge-not-found' });
  });

  it('warns, and still records, when the charge is already settled', async () => {
    const cash: Payment = { ...received(30000), id: 'c1', target: 'charge', chargeId: 'l1_2026-10' };
    const { warnings } = await adjustFromAdvance(ctx, portfolio([received(90000), cash]), input(10000), today);
    expect(warnings).toEqual([{ code: 'charge-already-settled' }]);
    expect(paymentDocs()).toHaveLength(1);
  });

  it('warns when the adjustment is more than the charge still needs', async () => {
    const { warnings } = await adjustFromAdvance(ctx, portfolio([received(90000)]), input(40000), today);
    expect(warnings).toEqual([{ code: 'overpays-charge', excess: 10000 }]);
  });
});
