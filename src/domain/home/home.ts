// The home screen's one derivation (SPEC: Home screen): every card, already sorted, and this month's
// collected-versus-expected. Pure: the date comes in as an argument. All money comes from the ledger.
import { expectedPayDay } from '../expectedPayDay';
import { deriveLedger, type CollectionState } from '../ledger';
import { add, money, type Money } from '../money';
import { isRunning, monthOf, placeName, type Portfolio } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';

const EXPIRY_HORIZON_DAYS = 30;

export type Urgency = 'arrears' | 'expected-today' | 'expiring' | 'vacant' | 'other';

export type LeaseCard = {
  kind: 'lease';
  leaseId: string;
  tenantName: string;
  places: string[];
  /** Unpaid across every charge begun so far, inside the rent window or not (the ledger's `remaining`; not Arrears). */
  remaining: Money;
  arrears: Money;
  collection: CollectionState;
  urgency: Exclude<Urgency, 'vacant'>;
  /** The lease has ended but still owes money: it stays on the board until what is owed is paid. */
  ended: boolean;
  /** The lease's end date, when it falls within the horizon; otherwise null. */
  expiresOn: PakistanDate | null;
};
export type VacantCard = { kind: 'vacant'; unitId: string; propertyId: string; /** The property's one silent unit: removing the place means removing the property. */ implicit: boolean; place: string; urgency: 'vacant' };
export type HomeCard = LeaseCard | VacantCard;

export type HomeView = { collected: Money; expected: Money; cards: HomeCard[] };

const dayNumber = (date: string): number => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000;
const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

const RANK: Record<Urgency, number> = { arrears: 0, 'expected-today': 1, expiring: 2, vacant: 3, other: 4 };

export function deriveHome(portfolio: Portfolio, today: PakistanDate): HomeView {
  const month = monthOf(today);
  const sum = (xs: Money[]): Money => xs.reduce((a, b) => add(a, b), money(0));
  // Ended leases keep contributing: a lease that ended this month still has this month's charge, and
  // one that owes money stays visible (arrears never vanish because the tenant left).
  const live = portfolio.leases.filter((l) => !l.deleted);

  const leaseCards: LeaseCard[] = [];
  const charged: Money[] = [];
  const received: Money[] = [];
  for (const lease of live) {
    const ledger = deriveLedger(lease, portfolio.charges, portfolio.payments, today);
    for (const line of ledger.lines.filter((l) => l.month === month)) {
      charged.push(line.charged);
    }
    // Collected is cash actually received against this month's charges (SPEC: collected versus
    // expected). Advance Adjustments move no cash and credit carried from an earlier overpayment was
    // received earlier, so neither counts; line.paid, which includes both, is not used.
    const thisMonth = new Set(portfolio.charges.filter((c) => c.leaseId === lease.id && !c.deleted && c.month === month).map((c) => c.id));
    for (const p of portfolio.payments) {
      if (p.leaseId === lease.id && !p.deleted && p.target === 'charge' && p.source !== 'advance' && thisMonth.has(p.chargeId ?? '')) received.push(p.amount);
    }
    const ended = !isRunning(lease, today);
    if (ended && ledger.remaining <= 0) continue;
    const expiring = !ended && lease.endDate !== null && daysBetween(today, lease.endDate) <= EXPIRY_HORIZON_DAYS;
    const urgency: LeaseCard['urgency'] =
      ledger.collection === 'arrears' ? 'arrears'
      : ledger.remaining > 0 && Number(today.slice(8, 10)) === expectedPayDay(lease, portfolio.payments, portfolio.charges) ? 'expected-today'
      : expiring ? 'expiring'
      : 'other';
    leaseCards.push({
      kind: 'lease',
      leaseId: lease.id,
      tenantName: portfolio.tenants.find((t) => t.id === lease.tenantId)?.name ?? '',
      places: lease.unitIds.map((id) => placeName(portfolio, id)),
      remaining: ledger.remaining,
      arrears: ledger.arrears,
      collection: ledger.collection,
      urgency,
      ended,
      expiresOn: expiring ? lease.endDate : null,
    });
  }

  const occupied = new Set(live.filter((l) => isRunning(l, today)).flatMap((l) => l.unitIds));
  const vacantCards: VacantCard[] = portfolio.units
    .filter((u) => !u.archived && !occupied.has(u.id))
    .map((u) => ({ kind: 'vacant', unitId: u.id, propertyId: u.propertyId, implicit: u.implicit, place: placeName(portfolio, u.id), urgency: 'vacant' }));

  const within = (a: HomeCard, b: HomeCard): number => {
    if (a.kind !== 'lease' || b.kind !== 'lease') return 0;
    if (a.urgency === 'arrears') return b.arrears - a.arrears;
    if (a.urgency === 'expiring') return (a.expiresOn! < b.expiresOn! ? -1 : a.expiresOn! > b.expiresOn! ? 1 : 0);
    return 0;
  };
  const cards = [...leaseCards, ...vacantCards]
    .map((card, i) => ({ card, i }))
    .sort((a, b) => RANK[a.card.urgency] - RANK[b.card.urgency] || within(a.card, b.card) || a.i - b.i)
    .map(({ card }) => card);

  return { collected: sum(received), expected: sum(charged), cards };
}
