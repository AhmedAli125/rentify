/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { addRental } from '../commands/rentalCommands';
import { emptyPortfolio } from '../domain/portfolio';
import { PortfolioProvider, usePortfolio } from './usePortfolio';

beforeEach(() => fake.reset());

const wrapper = ({ children }: { children: ReactNode }) => <PortfolioProvider portfolioId="p1">{children}</PortfolioProvider>;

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
