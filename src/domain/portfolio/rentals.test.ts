import { money } from '../money';
import { pakistanDate } from '../../platform/clock';
import { activeLeaseOnUnit, currentRent, isRunning, listRentals, tenantLeases } from './rentals';
import type { Lease, Portfolio } from './types';

const lease = (over: Partial<Lease> = {}): Lease => ({
  id: 'l1',
  tenantId: 't1',
  unitIds: ['u1'],
  startDate: pakistanDate('2026-01-10'),
  endDate: null,
  rentPeriods: [{ effectiveFrom: '2026-01', amount: money(30000) }],
  advanceAgreed: money(60000),
  deleted: false,
  ...over,
});

const portfolio = (leases: Lease[]): Portfolio => ({
  properties: [{ id: 'p1', address: '12 Garden Road' }],
  units: [
    { id: 'u1', propertyId: 'p1', name: '', implicit: true },
    { id: 'u2', propertyId: 'p1', name: 'Upper', implicit: false },
  ],
  tenants: [{ id: 't1', name: 'Bilal', phone: '0300', cnic: '', alternateContact: '', notes: '' }],
  leases,
  charges: [],
  payments: [],
  settlements: [],
});

describe('currentRent', () => {
  it('is the amount of the latest rent period in effect, leaving earlier months untouched', () => {
    const l = lease({
      rentPeriods: [
        { effectiveFrom: '2026-01', amount: money(30000) },
        { effectiveFrom: '2026-07', amount: money(33000) },
      ],
    });
    expect(currentRent(l, pakistanDate('2026-06-30'))).toBe(30000);
    expect(currentRent(l, pakistanDate('2026-07-01'))).toBe(33000);
  });
});

// One model of "ended" (ticket 15): a lease's `endDate` is the last day it runs. It is running through
// that day, and ended from the next. No end date means open-ended. Every module asks `isRunning`.
describe('isRunning', () => {
  const today = pakistanDate('2026-03-10');
  it('is running with no end date, and through the end date itself', () => {
    expect(isRunning(lease(), today)).toBe(true);
    expect(isRunning(lease({ endDate: pakistanDate('2026-03-10') }), today)).toBe(true);
    expect(isRunning(lease({ endDate: pakistanDate('2026-06-30') }), today)).toBe(true);
  });
  it('has ended the day after its end date, and a deleted lease never runs', () => {
    expect(isRunning(lease({ endDate: pakistanDate('2026-03-09') }), today)).toBe(false);
    expect(isRunning(lease({ deleted: true }), today)).toBe(false);
  });
});

describe('activeLeaseOnUnit', () => {
  const today = pakistanDate('2026-03-10');
  it('finds a running lease covering the unit, including one with a future end date', () => {
    expect(activeLeaseOnUnit(portfolio([lease()]), 'u1', today)?.id).toBe('l1');
    expect(activeLeaseOnUnit(portfolio([lease({ endDate: pakistanDate('2026-12-31') })]), 'u1', today)?.id).toBe('l1');
  });
  it('ignores ended and soft-deleted leases and other units', () => {
    const p = portfolio([lease({ endDate: pakistanDate('2026-03-01') }), lease({ id: 'l2', deleted: true })]);
    expect(activeLeaseOnUnit(p, 'u1', today)).toBeUndefined();
    expect(activeLeaseOnUnit(portfolio([lease()]), 'u2', today)).toBeUndefined();
  });
});

describe('tenantLeases', () => {
  it('lists every live lease of one tenant, newest first, ended ones included', () => {
    const p = portfolio([
      lease({ id: 'old', startDate: pakistanDate('2024-01-01'), endDate: pakistanDate('2024-12-31') }),
      lease({ id: 'new', startDate: pakistanDate('2026-01-01') }),
      lease({ id: 'other', tenantId: 't2' }),
      lease({ id: 'gone', deleted: true }),
    ]);
    expect(tenantLeases(p, 't1').map((l) => l.id)).toEqual(['new', 'old']);
  });
});

describe('listRentals', () => {
  it('shows each live lease with tenant, units and rent; the silent unit is not named', () => {
    const rows = listRentals(portfolio([lease(), lease({ id: 'l2', deleted: true })]), pakistanDate('2026-02-01'));
    expect(rows).toEqual([{ leaseId: 'l1', tenantName: 'Bilal', places: ['12 Garden Road'], rent: 30000, endedOn: null, endsOn: null }]);
  });
  it('names units once a property has more than one, and lists a multi-unit lease as one row', () => {
    const rows = listRentals(portfolio([lease({ unitIds: ['u1', 'u2'] })]), pakistanDate('2026-02-01'));
    expect(rows).toHaveLength(1);
    expect(rows[0].places).toEqual(['12 Garden Road', '12 Garden Road - Upper']);
  });
});

describe('listRentals ended leases', () => {
  it('keeps an ended lease on the list, marked with the day it ended', () => {
    const rows = listRentals(portfolio([lease({ endDate: pakistanDate('2026-02-20') })]), pakistanDate('2026-03-01'));
    expect(rows).toHaveLength(1);
    expect(rows[0].endedOn).toBe('2026-02-20');
  });
  it('does not mark a lease whose end date has not passed', () => {
    const rows = listRentals(portfolio([lease({ endDate: pakistanDate('2026-03-01') })]), pakistanDate('2026-03-01'));
    expect(rows[0].endedOn).toBeNull();
    expect(rows[0].endsOn).toBe('2026-03-01');
  });
});
