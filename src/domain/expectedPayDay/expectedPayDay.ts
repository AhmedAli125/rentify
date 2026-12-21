// Expected Pay Day: the day of the month a tenant is likely to pay, learned from when they have
// actually paid (SPEC: Expected Pay Day). Pure: no clock, no I/O.
import type { Charge, Lease, Payment } from '../portfolio';

export type DayOfMonth = number;

const RENT_WINDOW_FIRST_DAY = 1;
const RENT_WINDOW_LAST_DAY = 15;
const MIN_PAYMENTS_TO_LEARN = 3;
const RECENT_PAYMENTS = 6;
const FALLBACK_DAYS_AFTER_START = 5;

const clampIntoWindow = (day: number): DayOfMonth => Math.min(RENT_WINDOW_LAST_DAY, Math.max(RENT_WINDOW_FIRST_DAY, day));
const dayOf = (date: string): number => Number(date.slice(8, 10));

// Median of whole days; an even count averages the middle two and rounds half up.
function median(days: number[]): number {
  const sorted = [...days].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.ceil((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * A landlord override always wins. Otherwise, with fewer than three rent payments: lease start day
 * plus five. With three or more: median day of the last six, plus one. Both are clamped into the rent
 * window (1st to 15th), so a tenant who habitually pays on the 20th is expected on the 15th and
 * surfaces as arrears on the 16th, not as "expected today". Uses `dateReceived`, never when it was
 * recorded. Only cash received for rent teaches it: soft-deleted payments, payments to the advance,
 * Advance Adjustments (no money changed hands) and payments against repairs or late fees do not count.
 */
export function expectedPayDay(lease: Lease, payments: Payment[], charges: Charge[] = []): DayOfMonth {
  if (lease.expectedPayDayOverride != null) return lease.expectedPayDayOverride;

  const nonRent = new Set(charges.filter((c) => c.kind !== 'rent').map((c) => c.id));
  const rent = payments
    .filter((p) => p.leaseId === lease.id && !p.deleted && p.target === 'charge' && p.source !== 'advance' && !nonRent.has(p.chargeId ?? ''))
    .sort((a, b) => (a.dateReceived < b.dateReceived ? -1 : a.dateReceived > b.dateReceived ? 1 : 0));

  if (rent.length < MIN_PAYMENTS_TO_LEARN) return clampIntoWindow(dayOf(lease.startDate) + FALLBACK_DAYS_AFTER_START);
  return clampIntoWindow(median(rent.slice(-RECENT_PAYMENTS).map((p) => dayOf(p.dateReceived))) + 1);
}
