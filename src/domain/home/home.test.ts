import { money } from '../money';
import { emptyPortfolio, type Charge, type Lease, type Payment, type Portfolio } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { deriveHome } from './home';

const d = pakistanDate;

const lease = (id: string, unit: string, extra: Partial<Lease> = {}): Lease =>
  ({
    id, tenantId: `t-${id}`, unitIds: [unit], startDate: d('2026-01-01'), endDate: null,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }], advanceAgreed: money(0), deleted: false, ...extra,
  }) as Lease;
const charge = (leaseId: string, month: string, amount = 30000): Charge =>
  ({ id: `${leaseId}_${month}`, leaseId, month, kind: 'rent', proposedAmount: money(amount), amount: money(amount), deleted: false }) as Charge;
const pay = (leaseId: string, month: string, amount: number, date = '2026-02-03'): Payment =>
  ({
    id: `p-${leaseId}-${month}-${amount}-${date}`, leaseId, target: 'charge', chargeId: `${leaseId}_${month}`, amount: money(amount),
    method: 'cash', dateReceived: d(date), note: '', recordedBy: 'u', deleted: false,
  }) as Payment;

function world(leases: Lease[], charges: Charge[] = [], payments: Payment[] = [], extraUnits: string[] = []): Portfolio {
  const unitIds = [...new Set([...leases.flatMap((l) => l.unitIds), ...extraUnits])];
  return {
    ...emptyPortfolio,
    properties: unitIds.map((u) => ({ id: `pr-${u}`, address: `House ${u}` })),
    units: unitIds.map((u) => ({ id: u, propertyId: `pr-${u}`, name: '', implicit: true })),
    tenants: leases.map((l) => ({ id: l.tenantId, name: `Tenant ${l.id}`, phone: '', cnic: '', alternateContact: '', notes: '' })),
    leases, charges, payments,
  };
}

const order = (p: Portfolio, today: string) => deriveHome(p, d(today)).cards.map((c) => `${c.kind === 'lease' ? c.leaseId : c.unitId}:${c.urgency}`);

describe('deriveHome ordering', () => {
  it('puts overdue first, then expected today, then expiring within 30 days, then vacant, then the rest', () => {
    // today 2026-02-10; lease start day 1 => expected pay day 6 by default, so pin it with overrides
    const p = world(
      [
        lease('rest', 'u1', { expectedPayDayOverride: 12 }),
        lease('today', 'u2', { expectedPayDayOverride: 10 }),
        lease('late', 'u3'),
        lease('expiring', 'u4', { endDate: d('2026-03-05'), expectedPayDayOverride: 12 }),
      ],
      ['rest', 'today', 'late', 'expiring'].flatMap((id) => [charge(id, '2026-01'), charge(id, '2026-02')]),
      [pay('rest', '2026-01', 30000), pay('today', '2026-01', 30000), pay('expiring', '2026-01', 30000), pay('late', '2026-01', 10000)],
      ['u5'],
    );
    expect(order(p, '2026-02-10')).toEqual(['late:overdue', 'today:expected-today', 'expiring:expiring', 'u5:vacant', 'rest:other']);
  });

  it('lists overdue by the largest arrears first', () => {
    const p = world([lease('a', 'u1'), lease('b', 'u2')], [charge('a', '2026-01', 10000), charge('b', '2026-01', 50000)]);
    expect(order(p, '2026-02-10')).toEqual(['b:overdue', 'a:overdue']);
  });

  it('an expiring lease that is also in arrears stays overdue', () => {
    const p = world([lease('a', 'u1', { endDate: d('2026-02-20') })], [charge('a', '2026-01')]);
    expect(order(p, '2026-02-10')).toEqual(['a:overdue']);
  });

  it('a settled tenant is not "expected today" even on their pay day', () => {
    const p = world([lease('a', 'u1', { expectedPayDayOverride: 10 })], [charge('a', '2026-02')], [pay('a', '2026-02', 30000)]);
    expect(order(p, '2026-02-10')).toEqual(['a:other']);
  });

  it('a lease ending more than 30 days away, or already ended, is not expiring; 30 days exactly is', () => {
    const base = (end: string) => world([lease('a', 'u1', { endDate: d(end), expectedPayDayOverride: 12 })]);
    expect(order(base('2026-03-12'), '2026-02-10')).toEqual(['a:expiring']); // 30 days
    expect(order(base('2026-03-13'), '2026-02-10')).toEqual(['a:other']); // 31 days
    expect(order(base('2026-02-09'), '2026-02-10')).toEqual(['u1:vacant']); // ended yesterday: unit vacant
  });

  it('ignores deleted leases; their unit is vacant', () => {
    const p = world([lease('a', 'u1', { deleted: true })]);
    expect(order(p, '2026-02-10')).toEqual(['u1:vacant']);
  });

  it('an empty portfolio has no cards and zero totals', () => {
    expect(deriveHome(emptyPortfolio, d('2026-02-10'))).toEqual({ collected: 0, expected: 0, cards: [] });
  });
});

describe('deriveHome cards', () => {
  it('carries tenant, places, outstanding amount, arrears, state and expiry for the card', () => {
    const p = world([lease('a', 'u1', { endDate: d('2026-02-25') })], [charge('a', '2026-01'), charge('a', '2026-02')], [pay('a', '2026-01', 10000)]);
    const [card] = deriveHome(p, d('2026-02-10')).cards;
    expect(card).toMatchObject({
      kind: 'lease', leaseId: 'a', tenantName: 'Tenant a', places: ['House u1'], outstanding: 50000, arrears: 20000,
      collection: 'arrears', urgency: 'overdue', expiresOn: '2026-02-25',
    });
  });

  it('a vacant unit card names its place', () => {
    const [card] = deriveHome(world([], [], [], ['u9']), d('2026-02-10')).cards;
    expect(card).toEqual({ kind: 'vacant', unitId: 'u9', place: 'House u9', urgency: 'vacant' });
  });
});

describe('deriveHome month totals', () => {
  it('collected versus expected is this month only: rent charged this month and what has been put against it', () => {
    const p = world(
      [lease('a', 'u1'), lease('b', 'u2')],
      [charge('a', '2026-01'), charge('a', '2026-02'), charge('b', '2026-02', 20000)],
      [pay('a', '2026-01', 30000, '2026-01-05'), pay('a', '2026-02', 12000), pay('b', '2026-02', 20000)],
    );
    expect(deriveHome(p, d('2026-02-10'))).toMatchObject({ expected: 50000, collected: 32000 });
  });

  it('ignores deleted leases and next month charges', () => {
    const p = world([lease('a', 'u1', { deleted: true }), lease('b', 'u2')], [charge('a', '2026-02'), charge('b', '2026-02'), charge('b', '2026-03')]);
    expect(deriveHome(p, d('2026-02-10'))).toMatchObject({ expected: 30000, collected: 0 });
  });
});
