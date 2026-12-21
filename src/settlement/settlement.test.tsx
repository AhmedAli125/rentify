/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { settlementStrings as s } from './strings';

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
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: '2026-02-28', advanceAgreed: 50000, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }],
  });
  fake.docs.set(`${base}/charges/l1_2026-01`, { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 30000, deleted: false });
  fake.docs.set(`${base}/charges/l1_2026-02`, { leaseId: 'l1', month: '2026-02', kind: 'rent', proposedAmount: 30000, deleted: false });
  fake.docs.set(`${base}/payments/jan`, { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 30000, method: 'cash', dateReceived: '2026-01-03', note: '', recordedBy: 'uid-1', deleted: false });
  fake.docs.set(`${base}/payments/adv`, { leaseId: 'l1', target: 'advance', amount: 50000, method: 'cash', dateReceived: '2026-01-01', note: '', recordedBy: 'uid-1', deleted: false });
});

describe('settling a lease', () => {
  it('is offered only once the lease has ended, never automatically', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...fake.docs.get(`${base}/leases/l1`)!, endDate: null });
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
    await waitFor(() => screen.getByText('Bilal'));
    expect(screen.queryByRole('button', { name: s.open })).toBeNull();
  });

  it('shows advance, arrears and deductions, makes the record, and then only reads it', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    expect(fake.docs.has(`${base}/settlements/l1`)).toBe(false); // ending created nothing
    await fireEvent.press(screen.getByRole('button', { name: s.open }));

    await waitFor(() => screen.getByText(s.advanceHeld('Rs 50,000')));
    expect(screen.getByText(s.arrears('Rs 30,000'))).toBeTruthy();
    await type(s.deductionDescription, 'Broken window');
    await type(s.deductionAmount, '5000');
    await fireEvent.press(screen.getByRole('button', { name: s.addDeduction }));
    await waitFor(() => screen.getByText(s.deduction('Broken window', 'Rs 5,000')));
    expect(screen.getByText(s.handBack('Rs 15,000'))).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => expect(fake.docs.get(`${base}/settlements/l1`)).toMatchObject({ refund: 15000, owed: 35000, tenantOwes: 0 }));

    // Now a record: figures are read-only, with no confirm and no editing.
    await waitFor(() => screen.getByText(s.settledOn('2026-03-10')));
    expect(screen.getByText(s.handBack('Rs 15,000'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: s.confirm })).toBeNull();
    expect(screen.queryByLabelText(s.deductionAmount)).toBeNull();
  });

  it('says the tenant owes when the advance falls short', async () => {
    fake.docs.set(`${base}/payments/adv`, { ...fake.docs.get(`${base}/payments/adv`)!, amount: 10000 });
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
    await waitFor(() => screen.getByRole('button', { name: s.open }));
    await fireEvent.press(screen.getByRole('button', { name: s.open }));
    await waitFor(() => screen.getByText(s.tenantOwes('Rs 20,000')));
  });
});
