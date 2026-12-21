import { money } from '../money';
import type { Charge, Lease, Payment } from '../portfolio';
import { pakistanDate } from '../../platform/clock';
import { expectedPayDay } from './expectedPayDay';

const lease = (startDate: string, over: Partial<Lease> = {}) => ({ id: 'l1', startDate: pakistanDate(startDate), ...over }) as Lease;
const pay = (dateReceived: string, over: Partial<Payment> = {}): Payment =>
  ({ id: `p-${dateReceived}`, leaseId: 'l1', target: 'charge', chargeId: 'l1_x', amount: money(1000), method: 'cash', dateReceived: pakistanDate(dateReceived), note: '', recordedBy: 'u', deleted: false, ...over }) as Payment;
const days = (...ds: string[]) => ds.map((d, i) => pay(`2026-${String((i % 12) + 1).padStart(2, '0')}-${d}`));

type Case = { name: string; lease: Lease; payments: Payment[]; day: number };

const cases: Case[] = [
  // Below the threshold: lease start day + 5.
  { name: 'no payments: start day + 5', lease: lease('2026-01-01'), payments: [], day: 6 },
  { name: 'one payment is below the threshold, history ignored', lease: lease('2026-01-02'), payments: days('12'), day: 7 },
  { name: 'two payments still below the threshold', lease: lease('2026-01-01'), payments: days('12', '14'), day: 6 },
  { name: 'start day + 5 past the window clamps to the 15th', lease: lease('2026-01-14'), payments: [], day: 15 },
  // At the threshold: median + 1.
  { name: 'three payments: median + 1', lease: lease('2026-01-01'), payments: days('03', '05', '08'), day: 6 },
  { name: 'median is of days, order of arrival is irrelevant', lease: lease('2026-01-01'), payments: days('08', '03', '05'), day: 6 },
  // Last six only; an outlier month ages out of it.
  { name: 'outlier month does not move the median', lease: lease('2026-01-01'), payments: days('05', '05', '28', '05', '06', '04'), day: 6 },
  { name: 'only the six most recent payments count', lease: lease('2026-01-01'), payments: [
      pay('2025-01-14'), pay('2025-02-14'), pay('2025-03-14'),
      pay('2025-10-02'), pay('2025-11-02'), pay('2025-12-02'), pay('2026-01-02'), pay('2026-02-02'), pay('2026-03-02')], day: 3 },
  { name: 'even count: median averages the middle two, rounded up', lease: lease('2026-01-01'), payments: days('03', '04', '05', '06', '07', '08'), day: 7 },
  // Clamping at both ends.
  { name: 'habitual payer on the 20th clamps to the 15th, so the 16th is arrears not expected', lease: lease('2026-01-01'), payments: days('20', '20', '20'), day: 15 },
  { name: 'payer on the 14th, +1, still lands on the 15th', lease: lease('2026-01-01'), payments: days('14', '14', '14'), day: 15 },
  { name: 'median late-month payer clamps to the 15th', lease: lease('2026-01-01'), payments: days('27', '28', '29'), day: 15 },
  // What counts.
  { name: 'uses date received, not date recorded', lease: lease('2026-01-01'), payments: days('03', '03', '03').map((p) => ({ ...p, recordedAt: '2026-09-30' }) as Payment), day: 4 },
  { name: 'soft-deleted payments are ignored', lease: lease('2026-01-01'), payments: [...days('03', '03'), pay('2026-03-20', { deleted: true })], day: 6 },
  { name: 'advance payments are not rent behaviour', lease: lease('2026-01-01'), payments: [...days('03', '03'), pay('2026-03-20', { target: 'advance', chargeId: null })], day: 6 },
  { name: "another lease's payments are ignored", lease: lease('2026-01-01'), payments: [...days('03', '03'), pay('2026-03-20', { leaseId: 'other' })], day: 6 },
  // Override.
  { name: 'override wins over the fallback', lease: lease('2026-01-01', { expectedPayDayOverride: 10 }), payments: [], day: 10 },
  { name: 'override wins over the median', lease: lease('2026-01-01', { expectedPayDayOverride: 2 }), payments: days('09', '09', '09'), day: 2 },
  { name: 'null override means none', lease: lease('2026-01-01', { expectedPayDayOverride: null }), payments: [], day: 6 },
];

describe('expectedPayDay: only cash rent payments teach it', () => {
  const l = lease('2026-01-01');
  const rentPays = days('03', '03', '03');

  it('ignores advance adjustments (no money changed hands)', () => {
    const adjustment = pay('2026-03-20', { source: 'advance', method: null });
    expect(expectedPayDay(l, [...rentPays, adjustment, adjustment, adjustment])).toBe(4);
  });

  it('ignores payments against repairs and late fees', () => {
    const charges = [{ id: 'l1_repair-1', leaseId: 'l1', kind: 'repair' }, { id: 'l1_late-fee-1', leaseId: 'l1', kind: 'late-fee' }] as Charge[];
    const repair = pay('2026-03-20', { chargeId: 'l1_repair-1' });
    const fee = pay('2026-03-21', { chargeId: 'l1_late-fee-1' });
    expect(expectedPayDay(l, [...rentPays, repair, repair, fee], charges)).toBe(4);
  });
});

describe('expectedPayDay', () => {
  it.each(cases)('$name', ({ lease: l, payments, day }) => {
    expect(expectedPayDay(l, payments)).toBe(day);
  });
});
