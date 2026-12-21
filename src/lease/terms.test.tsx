/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { statementStrings as st } from '../statement/strings';
import { termsStrings as s } from './termsStrings';

const base = 'portfolios/p_uid-1';
const clock = fixedClock('2026-02-10');
const rentCharge = (month: string, extra = {}) => ({ leaseId: 'l1', month, kind: 'rent', proposedAmount: 30000, deleted: false, ...extra });

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: '2026-12-31', advanceAgreed: 0, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }],
  });
  fake.docs.set(`${base}/charges/l1_2026-01`, rentCharge('2026-01'));
  fake.docs.set(`${base}/charges/l1_2026-02`, rentCharge('2026-02'));
  fake.docs.set(`${base}/payments/p1`, {
    leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 30000, method: 'cash', dateReceived: '2026-01-05', note: '', recordedBy: 'uid-1', deleted: false,
  });
});

async function openStatement() {
  await render(<AppRoot clock={clock} initialView="rentals" />);
  await waitFor(() => screen.getByRole('button', { name: st.open }));
  await fireEvent.press(screen.getByRole('button', { name: st.open }));
  await waitFor(() => screen.getAllByTestId('statement-row'));
}
const lease = () => fake.docs.get(`${base}/leases/l1`)!;
const activity = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/activity/`)).map(([, d]) => d.type);

describe('lease terms, from the statement', () => {
  it('raises the rent from a month: new period, current month re-proposed, earlier month untouched', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.raiseRent }));
    await fireEvent.changeText(screen.getByLabelText(s.month), '2026-02');
    await fireEvent.changeText(screen.getByLabelText(s.amount), '35,000');
    await fireEvent.press(screen.getByRole('button', { name: s.raiseSave }));

    await waitFor(() => expect(lease().rentPeriods).toHaveLength(2));
    expect(lease().rentPeriods[1]).toEqual({ effectiveFrom: '2026-02', amount: 35000 });
    expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ revisedProposal: 35000 });
    expect(fake.docs.get(`${base}/charges/l1_2026-01`)).not.toHaveProperty('revisedProposal');
    await waitFor(() => screen.getByRole('button', { name: st.raiseRent })); // back on the statement
    expect(activity()).toContain('rentRaised');
  });

  it('refuses a month that is not after the lease\'s latest rent period', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.raiseRent }));
    await fireEvent.changeText(screen.getByLabelText(s.month), '2026-01');
    await fireEvent.changeText(screen.getByLabelText(s.amount), '35000');
    await fireEvent.press(screen.getByRole('button', { name: s.raiseSave }));
    await waitFor(() => screen.getByText(s.error('not-after-latest-period')));
  });

  it('tells the landlord which months it left alone because they have a payment on them', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...lease(), startDate: '2025-12-01', rentPeriods: [{ effectiveFrom: '2025-12', amount: 30000 }] });
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.raiseRent }));
    await fireEvent.changeText(screen.getByLabelText(s.month), '2026-01');
    await fireEvent.changeText(screen.getByLabelText(s.amount), '35000');
    await fireEvent.press(screen.getByRole('button', { name: s.raiseSave }));

    await waitFor(() => screen.getByText(s.kept('2026-01')));
    expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ revisedProposal: 35000 });
  });

  it('extends the lease: a later last day on the same lease', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.extendLease }));
    await fireEvent.changeText(screen.getByLabelText(s.newEnd), '2027-06-30');
    await fireEvent.press(screen.getByRole('button', { name: s.extendSave }));

    await waitFor(() => expect(lease().endDate).toBe('2027-06-30'));
    expect(activity()).toContain('leaseExtended');
  });

  it('refuses an extension that is not later', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.extendLease }));
    await fireEvent.changeText(screen.getByLabelText(s.newEnd), '2026-06-30');
    await fireEvent.press(screen.getByRole('button', { name: s.extendSave }));

    await waitFor(() => screen.getByText(s.error('end-not-later')));
    expect(lease().endDate).toBe('2026-12-31');
  });

  it('sets the expected pay day, refuses a day outside the rent window, and clears it when blank', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.payDay }));
    await fireEvent.changeText(screen.getByLabelText(s.day), '20');
    await fireEvent.press(screen.getByRole('button', { name: s.paySave }));
    await waitFor(() => screen.getByText(s.error('day-outside-window')));

    await fireEvent.changeText(screen.getByLabelText(s.day), '9');
    await fireEvent.press(screen.getByRole('button', { name: s.paySave }));
    await waitFor(() => expect(lease().expectedPayDayOverride).toBe(9));

    await fireEvent.press(screen.getByRole('button', { name: st.payDay }));
    await fireEvent.changeText(screen.getByLabelText(s.day), '');
    await fireEvent.press(screen.getByRole('button', { name: s.paySave }));
    await waitFor(() => expect(lease().expectedPayDayOverride).toBeNull());
  });
});

describe('deleting from the statement (soft, restorable from Activity)', () => {
  it('deletes a payment and leaves it in the record, flagged', async () => {
    await openStatement();
    const row = screen.getAllByTestId('statement-row').find((r) => within(r).queryByText(st.paid('cash', '5 Jan 2026')))!;
    await fireEvent.press(within(row).getByRole('button', { name: st.deleteEntry }));

    await waitFor(() => expect(fake.docs.get(`${base}/payments/p1`)).toMatchObject({ deleted: true, amount: 30000 }));
    expect(activity()).toContain('paymentDeleted');
  });

  it('deletes a charge', async () => {
    await openStatement();
    const row = screen.getAllByTestId('statement-row').find((r) => within(r).queryByText(st.charged('rent', '1 Feb 2026')))!;
    await fireEvent.press(within(row).getByRole('button', { name: st.deleteEntry }));

    await waitFor(() => expect(fake.docs.get(`${base}/charges/l1_2026-02`)).toMatchObject({ deleted: true }));
    expect(activity()).toContain('chargeDeleted');
  });

  it('deletes the lease and returns to the list', async () => {
    await openStatement();
    await fireEvent.press(screen.getByRole('button', { name: st.deleteLease }));

    await waitFor(() => expect(lease().deleted).toBe(true));
    expect(activity()).toContain('leaseDeleted');
    await waitFor(() => expect(screen.queryByRole('button', { name: st.deleteLease })).toBeNull());
  });
});
