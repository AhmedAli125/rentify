/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { rentalStrings as r } from '../rentals/strings';
import { paymentStrings as s } from './strings';

const base = 'portfolios/p_uid-1';
const payments = () => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${base}/payments/`));

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-02-01', endDate: null, advanceAgreed: 60000, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-02', amount: 30000 }],
  });
});

const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

async function openPaymentForm() {
  await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-10')} />);
  await waitFor(() => screen.getByText(s.remaining('Rs 30,000')));
  await fireEvent.press(screen.getByRole('button', { name: s.record }));
}

describe('recording a payment', () => {
  it('shows what is remaining on the lease, and a partial payment immediately reduces it', async () => {
    await openPaymentForm();
    await type(s.amount, '12000');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));

    await waitFor(() => expect(screen.getByText(s.remaining('Rs 18,000'))).toBeTruthy());
    expect(payments()).toHaveLength(1);
    expect(payments()[0][1]).toMatchObject({ amount: 12000, method: 'cash', dateReceived: '2026-02-10', recordedBy: 'uid-1', chargeId: 'l1_2026-02' });
  });

  it('works offline: the write lands in the local store before any server acknowledgement', async () => {
    await openPaymentForm(); // the fake is offline (fromCache) by default
    await type(s.amount, '30000');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(screen.getByText(s.settled)).toBeTruthy());
    expect(payments()).toHaveLength(1);
  });

  it('chooses the method and an editable date received', async () => {
    await openPaymentForm();
    await type(s.amount, '5000');
    await fireEvent.press(screen.getByRole('button', { name: s.method('jazzcash') }));
    await type(s.dateReceived, '2026-02-04');
    await type(s.note, 'via brother');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(payments()).toHaveLength(1));
    expect(payments()[0][1]).toMatchObject({ method: 'jazzcash', dateReceived: '2026-02-04', note: 'via brother' });
  });

  it('warns about overpaying as you type, and still saves', async () => {
    await openPaymentForm();
    await type(s.amount, '31000');
    expect(screen.getByText(s.warning({ code: 'overpays-charge', excess: 1000 }))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(payments()).toHaveLength(1));
  });

  it('warns about a date before the lease started, and still saves', async () => {
    await openPaymentForm();
    await type(s.amount, '100');
    await type(s.dateReceived, '2026-01-20');
    expect(screen.getByText(s.warning({ code: 'before-lease-start' }))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(payments()).toHaveLength(1));
  });

  it('refuses a missing amount and a malformed date, writing nothing', async () => {
    await openPaymentForm();
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    expect(screen.getByText(s.error('amount-invalid'))).toBeTruthy();
    await type(s.amount, '10');
    await type(s.dateReceived, '2026-02-31');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    expect(screen.getByText(s.error('date-invalid'))).toBeTruthy();
    expect(payments()).toHaveLength(0);
  });

  it('cancel returns to the list without writing', async () => {
    await openPaymentForm();
    await fireEvent.press(screen.getByRole('button', { name: s.cancel }));
    expect(screen.getByText(r.title)).toBeTruthy();
    expect(payments()).toHaveLength(0);
  });
});
