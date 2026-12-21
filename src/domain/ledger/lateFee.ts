import { monthOf, type Charge, type Lease, type Payment } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';
import { deriveLedger } from './ledger';

/**
 * Whether to point out that a lease is late and offer a late fee. Only ever an offer: the landlord
 * accepts (by adding the charge) or ignores. Nothing in the app adds a late fee by itself. Offered
 * at most once per month while a live late fee exists for the current month.
 */
export function lateFeeOffer(lease: Lease, charges: Charge[], payments: Payment[], asOf: PakistanDate): boolean {
  if (deriveLedger(lease, charges, payments, asOf).collection !== 'arrears') return false;
  const month = monthOf(asOf);
  return !charges.some((c) => c.leaseId === lease.id && c.kind === 'late-fee' && c.month === month && !c.deleted);
}
