/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { advanceStrings } from '../advance/strings';
import { chargeStrings } from '../charges/strings';
import { fixedClock } from '../platform/clock';
import { statementStrings as s } from './strings';

const base = 'portfolios/p_uid-1';
const rent = (month: string, amount: number) => ({ leaseId: 'l1', month, kind: 'rent', amount, deleted: false });
const pay = (extra: object) => ({ leaseId: 'l1', target: 'charge', method: 'cash', note: '', recordedBy: 'uid-1', deleted: false, ...extra });

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1', 'uid-2'], members: {} });
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: '2026-02-28', advanceAgreed: 60000, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }, { effectiveFrom: '2026-02', amount: 35000 }],
  });
  fake.docs.set(`${base}/charges/l1_2026-01`, rent('2026-01', 30000));
  fake.docs.set(`${base}/charges/l1_2026-02`, rent('2026-02', 35000));
  fake.docs.set(`${base}/charges/l1_repair-a`, { leaseId: 'l1', month: '2026-02', kind: 'repair', amount: 1500, deleted: false });
  fake.docs.set(`${base}/payments/p1`, pay({ chargeId: 'l1_2026-01', amount: 20000, dateReceived: '2026-01-10' }));
  fake.docs.set(`${base}/payments/p2`, pay({ chargeId: 'l1_2026-02', amount: 5000, method: 'bank-transfer', dateReceived: '2026-03-05', recordedBy: 'uid-2' }));
  fake.docs.set(`${base}/payments/adv`, pay({ target: 'advance', chargeId: null, amount: 60000, dateReceived: '2026-01-02' }));
});

async function openStatement() {
  await render(<AppRoot clock={fixedClock('2026-03-10')} initialView="rentals" />);
  await waitFor(() => screen.getByRole('button', { name: s.open }));
  await fireEvent.press(screen.getByRole('button', { name: s.open }));
  return waitFor(() => screen.getAllByTestId('statement-row'));
}

describe('lease statement', () => {
  it('shows every charge and payment in date order with the running balance, after the lease ended too', async () => {
    const rows = await openStatement();
    expect(rows).toHaveLength(5);
    expect(within(rows[0]).getByText(s.charged('rent', '1 Jan 2026'))).toBeTruthy();
    expect(within(rows[0]).getByText('Rs 30,000')).toBeTruthy();
    expect(within(rows[1]).getByText(s.paid('cash', '10 Jan 2026'))).toBeTruthy();
    expect(within(rows[1]).getByText(s.recordedBy(true))).toBeTruthy();
    expect(within(rows[2]).getByText(s.charged('rent', '1 Feb 2026'))).toBeTruthy();
    expect(within(rows[2]).getByText('Rs 35,000')).toBeTruthy(); // old and new rent each as charged
    expect(within(rows[3]).getByText(s.charged('repair', '1 Feb 2026'))).toBeTruthy();
    expect(within(rows[4]).getByText(s.paid('bank-transfer', '5 Mar 2026'))).toBeTruthy();
    expect(within(rows[4]).getByText(s.recordedBy(false))).toBeTruthy();
    expect(within(rows[4]).getByText(s.balance('Rs 41,500'))).toBeTruthy();
  });

  it('keeps the advance out of the statement but shows it in its own panel', async () => {
    const rows = await openStatement();
    expect(rows).toHaveLength(5);
    expect(screen.getByText(advanceStrings.title)).toBeTruthy();
    expect(screen.getByText(advanceStrings.held('Rs 60,000'))).toBeTruthy();
  });

  it('adds a repair charge from the lease screen', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: s.addCharge }));
    await fireEvent.press(screen.getByRole('button', { name: chargeStrings.kindName('other') }));
    await fireEvent.changeText(screen.getByLabelText(chargeStrings.amount), '700');
    await fireEvent.press(screen.getByRole('button', { name: chargeStrings.save }));
    await waitFor(() => expect(screen.getAllByTestId('statement-row')).toHaveLength(6));
  });

  it('offers a late fee for a late lease', async () => {
    await openStatement();
    expect(screen.getByText(chargeStrings.lateOffer)).toBeTruthy();
  });

  it('goes back to the rentals list', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: s.back }));
    await waitFor(() => screen.getByRole('button', { name: s.open }));
  });
});
