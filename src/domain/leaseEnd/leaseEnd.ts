// Ending a lease (ticket 15), planned without touching the store: what the final month's rent
// proposal becomes, which later rent charges fall away, and what is still owed. Pure; the command
// writes the plan and the screen shows the warning from the same function.
import { deriveLedger } from '../ledger';
import { expectedCharges } from '../rentSchedule';
import type { Money } from '../money';
import { monthOf, type Charge, type Lease, type Portfolio } from '../portfolio';
import type { PakistanDate } from '../../platform/clock';

export type EndPlan = {
  /** New proposal for the final month's rent charge, if that charge exists. A typed amount still wins. */
  finalCharge: { id: string; proposedAmount: Money } | null;
  /** Rent charges for months after the final month, to be soft-deleted. */
  withdrawn: string[];
  /** Still unpaid after ending: the figure the landlord is warned about, and that settlement picks up. */
  arrears: Money;
};

export function planEnd(portfolio: Portfolio, lease: Lease, endDate: PakistanDate, today: PakistanDate): EndPlan {
  const ended: Lease = { ...lease, endDate };
  const endMonth = monthOf(endDate);
  const held = new Map(portfolio.charges.map((c) => [c.id, c]));

  const proposal = expectedCharges(ended, endMonth).find((c) => c.month === endMonth);
  const existing = proposal && held.get(proposal.id);
  const finalCharge = proposal && existing && !existing.deleted ? { id: proposal.id, proposedAmount: proposal.proposedAmount } : null;

  const withdrawn = portfolio.charges
    .filter((c) => c.leaseId === lease.id && c.kind === 'rent' && !c.deleted && c.month > endMonth)
    .map((c) => c.id)
    .sort();

  const after: Charge[] = portfolio.charges
    .filter((c) => !withdrawn.includes(c.id))
    .map((c) => {
      if (finalCharge?.id !== c.id) return c;
      // A typed figure stays; otherwise the charge now stands at the proposal.
      const typed = c.amount !== c.proposedAmount;
      return { ...c, proposedAmount: finalCharge.proposedAmount, amount: typed ? c.amount : finalCharge.proposedAmount };
    });
  // Judged as of the later of today and the last day of the lease: whatever the begun charges leave unpaid is owed.
  const owedFrom: PakistanDate = (today > endDate ? today : endDate) as PakistanDate;
  const ledger = deriveLedger(ended, after, portfolio.payments, owedFrom);
  return { finalCharge, withdrawn, arrears: ledger.remaining };
}
