/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { fixedClock, pakistanDate, type Clock } from '../platform/clock';
import { addRental } from '../commands/rentalCommands';
import { emptyPortfolio } from '../domain/portfolio';
import { PortfolioProvider, usePortfolio } from './usePortfolio';

beforeEach(() => fake.reset());

const wrapperAt = (clock: Clock) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <PortfolioProvider portfolioId="p1" clock={clock}>{children}</PortfolioProvider>;
  };
const wrapper = wrapperAt(fixedClock('2026-01-15'));

describe('usePortfolio', () => {
  it('is loading outside a provider', async () => {
    const { result } = await renderHook(() => usePortfolio());
    expect(result.current.status).toBe('loading');
  });

  it('settles with an empty portfolio when nothing is stored', async () => {
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.status).not.toBe('loading'));
    expect(result.current.portfolio).toEqual(emptyPortfolio);
  });

  it('serves the whole portfolio from one subscription and follows later writes', async () => {
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.status).not.toBe('loading'));

    await act(() =>
      addRental({ portfolioId: 'p1', uid: 'u' }, result.current.portfolio, {
        place: { kind: 'new', address: '12 Garden Road' },
        tenant: { name: 'Bilal', phone: '1' },
        rent: money(30000),
        advanceAgreed: money(0),
        startDate: pakistanDate('2026-01-10'),
      }),
    );

    const p = result.current.portfolio;
    expect([p.properties.length, p.units.length, p.tenants.length, p.leases.length]).toEqual([1, 1, 1, 1]);
    expect(p.leases[0].unitIds).toEqual([p.units[0].id]);
  });

  it("does not show another portfolio's documents", async () => {
    fake.docs.set('portfolios/other/properties/x', { address: 'Not mine' });
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.status).not.toBe('loading'));

    expect(result.current.portfolio.properties).toEqual([]);
  });

  it('reports offline while serving from the on-device cache, ready once the server has answered', async () => {
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('offline'));

    await act(async () => fake.setOffline(false));

    expect(result.current.status).toBe('ready');
  });
});

describe('rent charge generation', () => {
  const seedLease = (id: string, startDate: string) =>
    fake.docs.set(`portfolios/p1/leases/${id}`, {
      tenantId: 't', unitIds: ['u'], startDate, endDate: null, advanceAgreed: 0, deleted: false,
      rentPeriods: [{ effectiveFrom: startDate.slice(0, 7), amount: 30000 }],
    });
  const commits = () => fake.calls.filter((c) => c === 'commit').length;

  it('materialises due charges as soon as the store loads, whichever screen is (not) open', async () => {
    seedLease('l1', '2026-01-10');
    const { result } = await renderHook(() => usePortfolio(), { wrapper }); // no screen at all
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(1));

    expect(result.current.portfolio.charges[0]).toMatchObject({
      id: 'l1_2026-01', leaseId: 'l1', month: '2026-01', proposedAmount: 21290, amount: 21290, deleted: false,
    });
  });

  it('generates once: a re-render or further snapshots do not write again', async () => {
    seedLease('l1', '2026-01-10');
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(1));
    await act(async () => fake.setOffline(false));
    expect(commits()).toBe(1);
  });

  it('generates offline, from the on-device cache', async () => {
    seedLease('l1', '2026-01-01');
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(1));
    expect(result.current.status).toBe('offline');
  });

  it('shows a typed amount as the standing amount and keeps the proposal', async () => {
    seedLease('l1', '2026-01-10');
    fake.docs.set('portfolios/p1/charges/l1_2026-01', { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 21290, amountOverride: 18000 });
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(1));
    expect(result.current.portfolio.charges[0]).toMatchObject({ proposedAmount: 21290, amount: 18000 });
    expect(commits()).toBe(0);
  });

  it('reads a manual charge with its kind and typed amount, and never generates one', async () => {
    seedLease('l1', '2026-01-10');
    fake.docs.set('portfolios/p1/charges/l1_repair-a1', { leaseId: 'l1', month: '2026-01', kind: 'repair', amount: 4500, note: 'tap', deleted: false });
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(2)); // the generated rent + the repair
    expect(result.current.portfolio.charges.find((c) => c.id === 'l1_repair-a1')).toMatchObject({ kind: 'repair', amount: 4500, proposedAmount: 4500, deleted: false });
  });

  it('a later clock brings the new month; the earlier month is not regenerated', async () => {
    seedLease('l1', '2026-01-01');
    let day = pakistanDate('2026-01-15');
    const { result } = await renderHook(() => usePortfolio(), { wrapper: wrapperAt({ today: () => day }) });
    await waitFor(() => expect(result.current.portfolio.charges).toHaveLength(1));

    day = pakistanDate('2026-02-01'); // the 1st arrives; any snapshot lets the store notice
    await act(async () => fake.setOffline(false));

    await waitFor(() => expect(result.current.portfolio.charges.map((c) => c.id)).toEqual(['l1_2026-01', 'l1_2026-02']));
    expect(commits()).toBe(2);
  });

  it('picks up a lease added during the session', async () => {
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.status).not.toBe('loading'));
    seedLease('l2', '2026-01-01');
    await act(async () => fake.setOffline(true)); // any snapshot delivers the new lease
    await waitFor(() => expect(result.current.portfolio.charges.map((c) => c.id)).toEqual(['l2_2026-01']));
  });

  it('serves payments, flagging a soft-deleted one, and counts them toward the ledger inputs', async () => {
    fake.docs.set('portfolios/p1/payments/a', { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 5000, method: 'cash', dateReceived: '2026-01-05', note: '', recordedBy: 'u', deleted: false });
    fake.docs.set('portfolios/p1/payments/b', { leaseId: 'l1', target: 'advance', amount: 100, method: 'cheque', dateReceived: '2026-01-05', note: 'x', recordedBy: 'u', deleted: true });
    const { result } = await renderHook(() => usePortfolio(), { wrapper });
    await waitFor(() => expect(result.current.portfolio.payments).toHaveLength(2));
    const [a, b] = result.current.portfolio.payments;
    expect([a.id, a.chargeId, a.deleted]).toEqual(['a', 'l1_2026-01', false]);
    expect([b.id, b.chargeId, b.deleted, b.target]).toEqual(['b', null, true, 'advance']);
  });
});
