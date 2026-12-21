// The portfolio store (ADR-0003): one subscription to the whole portfolio, exposed as one
// interface. Screens read from here and never query Firestore.
import { collection, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { emptyPortfolio, type Portfolio } from '../domain/portfolio';

export type SyncStatus = 'loading' | 'ready' | 'offline';
export type PortfolioState = { status: SyncStatus; portfolio: Portfolio };

const COLLECTIONS = ['properties', 'units', 'tenants', 'leases'] as const;
type Name = (typeof COLLECTIONS)[number];
type Slice = { docs: Array<Record<string, unknown>>; fromCache: boolean };

const Context = createContext<PortfolioState>({ status: 'loading', portfolio: emptyPortfolio });

export function PortfolioProvider({ portfolioId, children }: { portfolioId: string; children: ReactNode }) {
  const [slices, setSlices] = useState<Partial<Record<Name, Slice>>>({});

  useEffect(() => {
    setSlices({});
    const db = getFirestore();
    const unsubscribes = COLLECTIONS.map((name) =>
      onSnapshot(
        collection(db, `portfolios/${portfolioId}/${name}`),
        { includeMetadataChanges: true },
        (snap) => {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setSlices((prev) => ({ ...prev, [name]: { docs, fromCache: snap.metadata.fromCache } }));
        },
        () => undefined, // permission or network errors leave the last known data in place
      ),
    );
    return () => unsubscribes.forEach((u) => u());
  }, [portfolioId]);

  const value = useMemo<PortfolioState>(() => {
    const all = COLLECTIONS.map((n) => slices[n]);
    if (all.some((s) => !s)) return { status: 'loading', portfolio: emptyPortfolio };
    const get = (n: Name) => slices[n]!.docs;
    return {
      status: all.some((s) => s!.fromCache) ? 'offline' : 'ready',
      portfolio: { properties: get('properties'), units: get('units'), tenants: get('tenants'), leases: get('leases') } as unknown as Portfolio,
    };
  }, [slices]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const usePortfolio = (): PortfolioState => useContext(Context);
