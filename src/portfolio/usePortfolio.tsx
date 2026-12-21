// The portfolio store (ADR-0003): one subscription to the whole portfolio, exposed as one
// interface. Screens read from here and never query Firestore.
import { collection, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { generateRentCharges } from '../commands/chargeCommands';

import { emptyPortfolio, monthOf, type Charge, type Payment, type Portfolio } from '../domain/portfolio';
import type { Settlement } from '../domain/settlement';
import type { Clock } from '../platform/clock';

export type SyncStatus = 'loading' | 'ready' | 'offline';
export type PortfolioState = { status: SyncStatus; portfolio: Portfolio };

const COLLECTIONS = ['properties', 'units', 'tenants', 'leases', 'charges', 'payments', 'settlements'] as const;
type Name = (typeof COLLECTIONS)[number];
type Slice = { docs: Array<Record<string, unknown>>; fromCache: boolean };

const Context = createContext<PortfolioState>({ status: 'loading', portfolio: emptyPortfolio });

// A stored charge is what the schedule proposed unless the landlord typed a figure over it.
function toCharge(raw: Record<string, unknown>): Charge {
  // A manual charge (repair, late fee, other) stores only its typed `amount`; rent stores a proposal.
  // `revisedProposal` (a re-proposal after a rent rise or an early end) outranks the generated `proposedAmount`.
  const proposedAmount = (raw.revisedProposal ?? raw.proposedAmount ?? raw.amount) as Charge['proposedAmount'];
  return {
    id: raw.id as string,
    leaseId: raw.leaseId as string,
    month: raw.month as string,
    kind: (raw.kind as Charge['kind'] | undefined) ?? 'rent',
    proposedAmount,
    amount: (raw.amountOverride as Charge['amount'] | undefined) ?? proposedAmount,
    deleted: raw.deleted === true,
  };
}

function toPayment(raw: Record<string, unknown>): Payment {
  return {
    id: raw.id as string,
    leaseId: raw.leaseId as string,
    target: raw.target as Payment['target'],
    chargeId: (raw.chargeId as string | undefined) ?? null,
    amount: raw.amount as Payment['amount'],
    source: raw.source === 'advance' ? 'advance' : 'cash',
    method: (raw.method as Payment['method'] | undefined) ?? null,
    dateReceived: raw.dateReceived as Payment['dateReceived'],
    note: (raw.note as string | undefined) ?? '',
    recordedBy: raw.recordedBy as string,
    deleted: raw.deleted === true,
  };
}

// A settlement is stored as the frozen record it is; only the id (the lease's) and server time need shaping.
function toSettlement(raw: Record<string, unknown>): Settlement {
  const { id: _id, settledAt: _at, ...rest } = raw;
  void _id; void _at;
  return rest as unknown as Settlement;
}

export function PortfolioProvider({ portfolioId, clock, children }: { portfolioId: string; clock: Clock; children: ReactNode }) {
  const [slices, setSlices] = useState<Partial<Record<Name, Slice>>>({});
  // `{leaseId}|{YYYY-MM}` keys already handled this session, so each lease is generated once per month.
  const generated = useRef(new Set<string>());

  useEffect(() => {
    setSlices({});
    generated.current = new Set();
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
      portfolio: {
        properties: get('properties'),
        units: get('units'),
        tenants: get('tenants'),
        leases: get('leases'),
        charges: get('charges').map(toCharge),
        payments: get('payments').map(toPayment),
        settlements: get('settlements').map(toSettlement),
      } as unknown as Portfolio,
    };
  }, [slices]);

  // Materialise missing rent charges (ADR-0002). Lives here, not in a screen, so it cannot depend on
  // navigation. Runs from the cache too: offline is exactly when two devices might both generate.
  useEffect(() => {
    if (value.status === 'loading') return;
    const today = clock.today();
    const through = monthOf(today);
    const pending = value.portfolio.leases.filter((l) => !l.deleted && !generated.current.has(`${l.id}|${through}`));
    if (pending.length === 0) return;
    pending.forEach((l) => generated.current.add(`${l.id}|${through}`));
    generateRentCharges({ portfolioId }, { ...value.portfolio, leases: pending }, today).catch(() =>
      pending.forEach((l) => generated.current.delete(`${l.id}|${through}`)),
    );
  }, [value, clock, portfolioId]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const usePortfolio = (): PortfolioState => useContext(Context);
