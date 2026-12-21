/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { paymentStrings as p } from '../payments/strings';
import { advanceStrings as s } from './strings';

const base = 'portfolios/p_uid-1';

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
  fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
  fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
  fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-02-01', endDate: null, advanceAgreed: 90000, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-02', amount: 30000 }],
  });
});

const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

async function receiveAdvance(amount: string) {
  await fireEvent.press(screen.getByRole('button', { name: p.record }));
  await fireEvent.press(screen.getByRole('button', { name: p.toAdvance }));
  await type(p.amount, amount);
  await fireEvent.press(screen.getByRole('button', { name: p.save }));
}

describe('the advance panel', () => {
  it('shows agreed and received separately, and a second instalment adds to the running balance', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-10')} />);
    await waitFor(() => screen.getByText(s.agreed('Rs 90,000')));
    expect(screen.getByText(s.received('Rs 0'))).toBeTruthy();
    expect(screen.getByText(s.noReceipts)).toBeTruthy();

    await receiveAdvance('60000');
    await waitFor(() => screen.getByText(s.received('Rs 60,000')));
    expect(screen.getByText(s.outstanding('Rs 30,000'))).toBeTruthy();
    expect(screen.getByText(s.held('Rs 60,000'))).toBeTruthy();

    await receiveAdvance('30000');
    await waitFor(() => screen.getByText(s.received('Rs 90,000')));
    expect(screen.getByText(s.receipt('2026-02-10', 'Rs 30,000', 'Rs 90,000'))).toBeTruthy();
    expect(screen.getByText(s.receipt('2026-02-10', 'Rs 60,000', 'Rs 60,000'))).toBeTruthy();
  });

  it('an advance payment leaves the rent figures untouched', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-20')} />);
    await waitFor(() => screen.getByText(p.remaining('Rs 30,000')));
    expect(screen.getByText(p.arrears('Rs 30,000'))).toBeTruthy();
    await receiveAdvance('90000');
    await waitFor(() => screen.getByText(s.received('Rs 90,000')));
    expect(screen.getByText(p.remaining('Rs 30,000'))).toBeTruthy();
    expect(screen.getByText(p.arrears('Rs 30,000'))).toBeTruthy();
    expect(screen.queryByText(p.credit('Rs 90,000'))).toBeNull();
  });

  it('flags the advance non-refundable and back, writing only the flag', async () => {
    await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-10')} />);
    await waitFor(() => screen.getByText(s.agreed('Rs 90,000')));
    await fireEvent.press(screen.getByRole('button', { name: s.markNonRefundable }));
    await waitFor(() => screen.getByText(s.nonRefundable));
    expect(fake.docs.get(`${base}/leases/l1`)!.advanceNonRefundable).toBe(true);
    expect(screen.getByText(s.agreed('Rs 90,000'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: s.markRefundable }));
    await waitFor(() => expect(screen.queryByText(s.nonRefundable)).toBeNull());
    expect(fake.docs.get(`${base}/leases/l1`)!.advanceNonRefundable).toBe(false);
  });
});
