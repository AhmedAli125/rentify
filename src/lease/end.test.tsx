/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { homeStrings as h } from '../home/strings';
import { paymentStrings as p } from '../payments/strings';
import { rentalStrings as r } from '../rentals/strings';
import { leaseStrings as s } from './strings';

const base = 'portfolios/p_uid-1';
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: null, advanceAgreed: 0, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }],
  });
  fake.docs.set(`${base}/charges/l1_2026-01`, { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 30000, deleted: false });
  fake.docs.set(`${base}/charges/l1_2026-02`, { leaseId: 'l1', month: '2026-02', kind: 'rent', proposedAmount: 30000, deleted: false });
  fake.docs.set(`${base}/payments/jan`, { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 30000, method: 'cash', dateReceived: '2026-01-03', note: '', recordedBy: 'uid-1', deleted: false });
});

describe('ending a lease', () => {
  it('warns with the arrears amount, ends anyway, and leaves the unit vacant with the tenancy still readable', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-15')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));

    // The lease runs through its end date: ending on the 14th leaves 14 of 28 days, proposed 15000.
    await type(s.date, '2026-02-14');
    await waitFor(() => screen.getByText(s.finalMonth('Rs 15,000')));
    expect(screen.getByText(s.arrearsWarning('Rs 15,000'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: s.confirm }));

    await waitFor(() => screen.getByText(r.endedOn('2026-02-14')));
    expect(fake.docs.get(`${base}/leases/l1`)).toMatchObject({ endDate: '2026-02-14', deleted: false });
    expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ revisedProposal: 15000 });
    expect(screen.queryByRole('button', { name: s.open })).toBeNull();
    // Arrears are still visible and still payable on the ended lease.
    expect(screen.getByText(p.remaining('Rs 15,000'))).toBeTruthy();
    expect(screen.getByRole('button', { name: p.record })).toBeTruthy();
  });

  it('lets the landlord type over the prorated final-month amount', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-15')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));
    await type(s.date, '2026-02-14');
    await waitFor(() => screen.getByText(s.finalMonth('Rs 15,000')));
    await type(s.finalAmount, '20000');
    await fireEvent.press(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => screen.getByText(r.endedOn('2026-02-14')));
    expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ revisedProposal: 15000, amountOverride: 20000 });
    expect(screen.getByText(p.remaining('Rs 20,000'))).toBeTruthy();
  });

  it('shows no warning when the tenant is paid up', async () => {
    fake.docs.set(`${base}/payments/feb`, { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-02', amount: 30000, method: 'cash', dateReceived: '2026-02-03', note: '', recordedBy: 'uid-1', deleted: false });
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-15')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));
    await type(s.date, '2026-02-14');
    await waitFor(() => screen.getByText(s.finalMonth('Rs 15,000')));
    expect(screen.queryByText(/still owes/)).toBeNull();
  });

  it('refuses a last day before the lease started, without ending it', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-15')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));
    await type(s.date, '2025-12-01');
    await fireEvent.press(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => screen.getByText(s.error('end-before-start')));
    expect(fake.docs.get(`${base}/leases/l1`)!.endDate).toBeNull();
  });

  it('ending on the last day of the lease itself shows when the lease ends, until that day has passed', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-15')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => screen.getByText(r.endsOn('2026-02-15')));
    expect(fake.docs.get(`${base}/leases/l1`)!.endDate).toBe('2026-02-15');
  });

  it('home shows the unit vacant and the arrears still outstanding on the ended lease', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...fake.docs.get(`${base}/leases/l1`)!, endDate: '2026-01-31' });
    await render(<AppRoot clock={fixedClock('2026-03-10')} />);
    await waitFor(() => screen.getByText(h.vacant));
    const cards = screen.getAllByTestId('home-card');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText('Bilal')).toBeTruthy();
    expect(within(cards[0]).getByText(h.endedLease)).toBeTruthy();
    expect(within(cards[0]).getByText(h.state('arrears'))).toBeTruthy();
    expect(within(cards[1]).getByText(h.vacant)).toBeTruthy();
  });
});
