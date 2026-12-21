/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { emptyPortfolio, type Charge, type Payment, type Portfolio } from '../domain/portfolio';
import { pakistanDate } from '../platform/clock';
import { deletePayment, PaymentError, paymentWarnings, recordPayment, type PaymentInput } from './paymentCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const today = pakistanDate('2026-02-10');
const charge = (month: string, amount = 30000): Charge =>
  ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted: false });
const portfolio = (payments: Payment[] = [], leaseDeleted = false): Portfolio => ({
  ...emptyPortfolio,
  leases: [{ id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: null, rentPeriods: [], advanceAgreed: money(0), deleted: leaseDeleted }],
  charges: [charge('2026-01'), charge('2026-02')],
  payments,
});
const input = (extra: Partial<PaymentInput> = {}): PaymentInput => ({
  leaseId: 'l1', target: { kind: 'charge', chargeId: 'l1_2026-02' }, amount: money(10000), method: 'cash', note: '', ...extra,
});
const paymentDocs = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/payments/`));
const activity = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d);

beforeEach(() => fake.reset());

describe('recordPayment', () => {
  it('writes the payment and an activity record naming the actor in one batch', async () => {
    const { id } = await recordPayment(ctx, portfolio(), input({ note: 'half' }), today);

    expect(fake.docs.get(`${base}/payments/${id}`)).toEqual({
      leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-02', amount: 10000, method: 'cash', dateReceived: '2026-02-10',
      note: 'half', recordedBy: 'uid-1', recordedAt: 'SERVER_TS', deleted: false,
    });
    expect(activity()).toEqual([expect.objectContaining({ type: 'paymentRecorded', by: 'uid-1', paymentId: id, leaseId: 'l1', amount: 10000 })]);
    expect(fake.calls.filter((c) => c === 'commit')).toHaveLength(1);
  });

  it('date received defaults to today but an explicit date wins, kept apart from when it was recorded', async () => {
    const { id } = await recordPayment(ctx, portfolio(), input({ dateReceived: pakistanDate('2026-02-03') }), today);
    expect(fake.docs.get(`${base}/payments/${id}`)).toMatchObject({ dateReceived: '2026-02-03', recordedAt: 'SERVER_TS' });
  });

  it('a payment aimed at the advance is stored as such, with no charge', async () => {
    const { id } = await recordPayment(ctx, portfolio(), input({ target: { kind: 'advance' } }), today);
    const doc = fake.docs.get(`${base}/payments/${id}`)!;
    expect(doc).toMatchObject({ target: 'advance' });
    expect(doc).not.toHaveProperty('chargeId');
  });

  it('a partial payment is accepted with no warning', async () => {
    const { warnings } = await recordPayment(ctx, portfolio(), input({ amount: money(1) }), today);
    expect(warnings).toEqual([]);
  });

  it('warns, and still records, when the payment would overpay the charge', async () => {
    const { id, warnings } = await recordPayment(ctx, portfolio(), input({ amount: money(30001) }), today);
    expect(warnings).toEqual([{ code: 'overpays-charge', excess: 1 }]);
    expect(fake.docs.has(`${base}/payments/${id}`)).toBe(true);
  });

  it('counts earlier payments toward the overpay warning (the same rent recorded twice)', async () => {
    const earlier = { id: 'e', leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-02', amount: money(30000), deleted: false } as Payment;
    expect(paymentWarnings(portfolio([earlier]), input(), today)).toEqual([{ code: 'overpays-charge', excess: 10000 }]);
    expect(paymentWarnings(portfolio([{ ...earlier, deleted: true }]), input(), today)).toEqual([]);
  });

  it('warns, and still records, when dated before the lease started', async () => {
    const { warnings } = await recordPayment(ctx, portfolio(), input({ dateReceived: pakistanDate('2025-12-31') }), today);
    expect(warnings).toEqual([{ code: 'before-lease-start' }]);
    expect(paymentDocs()).toHaveLength(1);
  });

  it('advance payments never warn about overpaying a charge', () => {
    expect(paymentWarnings(portfolio(), input({ target: { kind: 'advance' }, amount: money(999999) }), today)).toEqual([]);
  });

  it.each([
    ['zero amount', input({ amount: money(0) })],
    ['negative amount', input({ amount: money(-5) })],
    ['unknown lease', input({ leaseId: 'nope' })],
    ['a charge of another lease', input({ target: { kind: 'charge', chargeId: 'l9_2026-02' } })],
    ['an unknown method', input({ method: 'barter' as never })],
  ])('refuses %s and writes nothing', async (_n, bad) => {
    await expect(recordPayment(ctx, portfolio(), bad, today)).rejects.toBeInstanceOf(PaymentError);
    expect(fake.calls).not.toContain('commit');
    expect(fake.docs.size).toBe(0);
  });

  it('refuses a deleted lease but accepts one that has ended (arrears paid late)', async () => {
    await expect(recordPayment(ctx, portfolio([], true), input(), today)).rejects.toBeInstanceOf(PaymentError);
    const ended = portfolio();
    ended.leases[0] = { ...ended.leases[0], endDate: pakistanDate('2026-01-31') };
    await expect(recordPayment(ctx, ended, input(), today)).resolves.toBeDefined();
  });
});

describe('deletePayment', () => {
  it('soft-deletes, keeps every other field, and appends an activity record', async () => {
    const { id } = await recordPayment(ctx, portfolio(), input(), today);
    await deletePayment({ ...ctx, uid: 'uid-2' }, id);

    expect(fake.docs.get(`${base}/payments/${id}`)).toMatchObject({ deleted: true, amount: 10000, recordedBy: 'uid-1' });
    expect(activity().at(-1)).toMatchObject({ type: 'paymentDeleted', by: 'uid-2', paymentId: id });
  });
});
