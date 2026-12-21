import { add, money, subtract, type Money } from '../money';
import { monthOf, type Charge, type ChargeKind, type Lease, type Payment, type PaymentMethod } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';

// One line of the lease statement. `balance` is what is owed after this line (negative: credit).
export type StatementEntry =
  | { kind: 'charge'; id: string; date: string; category: ChargeKind; amount: Money; balance: Money }
  | { kind: 'payment'; id: string; date: string; /** Null for an advance adjustment: no money changed hands. */
      method: PaymentMethod | null; recordedBy: string; note: string; amount: Money; balance: Money };

export type Statement = { entries: StatementEntry[]; balance: Money };

// Every charge begun so far and every cash payment for the lease, oldest first, with the running balance.
// A charge is dated the first of its month (it carries only a month). On the same day charges come
// before payments. The advance is its own balance and never appears here. Pure: same inputs as the
// ledger derivation, same filters, so the closing balance equals the ledger's remaining minus credit.
export function deriveStatement(lease: Lease, charges: Charge[], payments: Payment[], asOf: PakistanDate): Statement {
  const month = monthOf(asOf);
  type Raw = { date: string; order: 0 | 1; entry: StatementEntry extends infer E ? (E extends unknown ? Omit<E, 'balance'> : never) : never; signed: Money };
  const raw: Raw[] = [
    ...charges
      .filter((c) => c.leaseId === lease.id && !c.deleted && c.month <= month)
      .map((c): Raw => ({ date: `${c.month}-01`, order: 0, signed: c.amount, entry: { kind: 'charge', id: c.id, date: `${c.month}-01`, category: c.kind, amount: c.amount } })),
    ...payments
      .filter((p) => p.leaseId === lease.id && !p.deleted && p.target === 'charge')
      .map((p): Raw => ({
        date: p.dateReceived, order: 1, signed: money(-p.amount),
        entry: { kind: 'payment', id: p.id, date: p.dateReceived, method: p.method, recordedBy: p.recordedBy, note: p.note, amount: p.amount },
      })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order || (a.entry.id < b.entry.id ? -1 : 1)));

  let balance = money(0);
  const entries = raw.map((r) => {
    balance = r.signed >= 0 ? add(balance, r.signed) : subtract(balance, money(-r.signed));
    return { ...r.entry, balance } as StatementEntry;
  });
  return { entries, balance };
}
