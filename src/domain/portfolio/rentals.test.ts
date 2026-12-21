import { money } from '../money';
import { pakistanDate } from '../../platform/clock';
import { activeLeaseOnUnit, currentRent, listRentals } from './rentals';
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

describe('activeLeaseOnUnit', () => {
  it('finds a live lease covering the unit', () => {
    expect(activeLeaseOnUnit(portfolio([lease()]), 'u1')?.id).toBe('l1');
  });
  it('ignores ended and soft-deleted leases and other units', () => {
    const p = portfolio([lease({ endDate: pakistanDate('2026-03-01') }), lease({ id: 'l2', deleted: true })]);
    expect(activeLeaseOnUnit(p, 'u1')).toBeUndefined();
    expect(activeLeaseOnUnit(portfolio([lease()]), 'u2')).toBeUndefined();
  });
});

describe('listRentals', () => {
  it('shows each live lease with tenant, units and rent; the silent unit is not named', () => {
    const rows = listRentals(portfolio([lease(), lease({ id: 'l2', deleted: true })]), pakistanDate('2026-02-01'));
    expect(rows).toEqual([{ leaseId: 'l1', tenantName: 'Bilal', places: ['12 Garden Road'], rent: 30000 }]);
  });
  it('names units once a property has more than one, and lists a multi-unit lease as one row', () => {
    const rows = listRentals(portfolio([lease({ unitIds: ['u1', 'u2'] })]), pakistanDate('2026-02-01'));
    expect(rows).toHaveLength(1);
    expect(rows[0].places).toEqual(['12 Garden Road', '12 Garden Road - Upper']);
  });
});
