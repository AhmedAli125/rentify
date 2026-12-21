/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { emptyPortfolio, type Charge, type Lease, type Payment, type Portfolio } from '../domain/portfolio';
import { deriveAdvance } from '../domain/advance';
import { deriveLedger } from '../domain/ledger';
import { pakistanDate } from '../platform/clock';
import { settleLease, SettlementError } from './settlementCommands';

const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const base = 'portfolios/p1';
const today = pakistanDate('2026-04-10');
const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1', tenantId: 't', unitIds: ['u'], startDate: pakistanDate('2026-01-01'), endDate: pakistanDate('2026-03-31'),
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(1000) }], advanceAgreed: money(5000), deleted: false, ...over,
});
const charge = (month: string): Charge => ({ id: `l1_${month}`, leaseId: 'l1', month, kind: 'rent', proposedAmount: money(1000), amount: money(1000), deleted: false });
const advance = (amount: number): Payment =>
  ({ id: 'adv', leaseId: 'l1', target: 'advance', chargeId: null, amount: money(amount), method: 'cash', dateReceived: pakistanDate('2026-01-02'), note: '', recordedBy: 'u', deleted: false });
const portfolio = (over: Partial<Portfolio> = {}): Portfolio =>
  ({ ...emptyPortfolio, leases: [lease()], charges: [charge('2026-02'), charge('2026-03')], payments: [advance(5000)], ...over });
const under = (n: string) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/${n}/`));

beforeEach(() => fake.reset());

// What the app would see after the writes land: stored docs read back as the store does.
function after(p: Portfolio): Portfolio {
  const payments = under('payments').map(([k, d]) => ({ id: k.split('/').pop()!, chargeId: null, method: null, note: '', ...d })) as unknown as Payment[];
  const charges = under('charges').map(([k, d]) => ({ id: k.split('/').pop()!, proposedAmount: d.amount, ...d })) as unknown as Charge[];
  return { ...p, payments: [...p.payments, ...payments], charges: [...p.charges, ...charges] };
}

describe('settleLease', () => {
  it('draws arrears and deductions out of the advance, leaving a refund, and freezes the record', async () => {
    const p = portfolio();
    const view = await settleLease(ctx, p, { leaseId: 'l1', deductions: [{ description: 'Broken door', amount: money(1500) }] }, today);
    expect(view).toMatchObject({ advanceHeld: 5000, arrears: 2000, owed: 3500, refund: 1500, tenantOwes: 0 });

    const doc = fake.docs.get(`${base}/settlements/l1`)!;
    expect(doc).toMatchObject({
      leaseId: 'l1', settledOn: '2026-04-10', settledBy: 'uid-1', settledAt: 'SERVER_TS',
      advanceHeld: 5000, arrears: 2000, deductionsTotal: 1500, owed: 3500, appliedFromAdvance: 3500, net: 1500, refund: 1500, forfeited: 0, tenantOwes: 0, nonRefundable: false,
      deductions: [{ description: 'Broken door', amount: 1500 }],
    });

    // Same mechanism as mid-lease: Advance Adjustments, no cash, no method.
    const adj = under('payments').map(([, d]) => d);
    expect(adj).toHaveLength(3);
    expect(adj.every((d) => d.source === 'advance' && d.target === 'charge' && d.dateReceived === '2026-04-10' && !('method' in d))).toBe(true);

    const a = after(p);
    expect(deriveAdvance(a.leases[0], a.payments)).toMatchObject({ adjusted: 3500, held: 1500 });
    expect(deriveLedger(a.leases[0], a.charges, a.payments, today)).toMatchObject({ remaining: 0, paidToDate: 0, adjustedToDate: 3500 });
    expect(fake.docs.get(`${base}/charges/${doc.deductionChargeIds[0]}`)).toMatchObject({ leaseId: 'l1', kind: 'repair', amount: 1500, note: 'Broken door', deleted: false });
    expect(under('activity').map(([, d]) => d)).toEqual([expect.objectContaining({ type: 'leaseSettled', by: 'uid-1', leaseId: 'l1', amount: 1500 })]);
  });

  it('owing more than the advance: uses all of it, the shortfall stays an unpaid charge', async () => {
    const p = portfolio({ payments: [advance(1500)] });
    const view = await settleLease(ctx, p, { leaseId: 'l1', deductions: [{ description: 'Paint', amount: money(2000) }] }, today);
    expect(view).toMatchObject({ appliedFromAdvance: 1500, tenantOwes: 2500, refund: 0 });
    const a = after(p);
    expect(deriveAdvance(a.leases[0], a.payments).held).toBe(0);
    expect(deriveLedger(a.leases[0], a.charges, a.payments, today).remaining).toBe(2500);
  });

  it('a non-refundable advance meets what is owed and refunds nothing', async () => {
    const p = portfolio({ leases: [lease({ advanceNonRefundable: true })] });
    const view = await settleLease(ctx, p, { leaseId: 'l1', deductions: [] }, today);
    expect(view).toMatchObject({ refund: 0, forfeited: 3000, owed: 2000 });
    expect(fake.docs.get(`${base}/settlements/l1`)).toMatchObject({ refund: 0, forfeited: 3000, nonRefundable: true });
  });

  it('refuses only the impossible: still running, already settled, unknown lease, bad deduction', async () => {
    const run = (p: Portfolio, deductions = [] as Array<{ description: string; amount: number }>, id = 'l1') =>
      settleLease(ctx, p, { leaseId: id, deductions: deductions.map((d) => ({ ...d, amount: money(d.amount) })) }, today);
    await expect(run(portfolio({ leases: [lease({ endDate: null })] }))).rejects.toMatchObject({ code: 'lease-running' });
    await expect(run(portfolio({ leases: [lease({ endDate: pakistanDate('2026-04-10') })] }))).rejects.toMatchObject({ code: 'lease-running' });
    await expect(run(portfolio(), [], 'nope')).rejects.toMatchObject({ code: 'lease-not-found' });
    await expect(run(portfolio(), [{ description: 'x', amount: 0 }])).rejects.toMatchObject({ code: 'deduction-invalid' });
    await expect(run(portfolio(), [{ description: '  ', amount: 10 }])).rejects.toMatchObject({ code: 'deduction-invalid' });
    await run(portfolio());
    await expect(run(portfolio({ settlements: [{ leaseId: 'l1' } as never] }))).rejects.toBeInstanceOf(SettlementError);
    await expect(run(portfolio({ settlements: [{ leaseId: 'l1' } as never] }))).rejects.toMatchObject({ code: 'already-settled' });
  });
});
