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
import { adjustStrings as a } from './adjustStrings';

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

  describe('adjusting a charge from the advance (ticket 13)', () => {
    const seedCharges = () => {
      fake.docs.set(`${base}/charges/l1_2026-02`, { leaseId: 'l1', month: '2026-02', kind: 'rent', proposedAmount: 30000 });
      fake.docs.set(`${base}/charges/l1_2026-03`, { leaseId: 'l1', month: '2026-03', kind: 'rent', proposedAmount: 30000 });
    };

    it('settles the charge out of the advance: held drops, rent remaining drops, and the adjustment is listed apart from cash', async () => {
      seedCharges();
      await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
      await waitFor(() => screen.getByText(s.agreed('Rs 90,000')));
      await receiveAdvance('90000');
      await waitFor(() => screen.getByText(s.held('Rs 90,000')));
      expect(screen.getByText(p.remaining('Rs 60,000'))).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: a.open }));
      await fireEvent.press(screen.getByRole('button', { name: a.charge('2026-03') }));
      await type(a.amount, '30000');
      await fireEvent.press(screen.getByRole('button', { name: a.save }));

      await waitFor(() => screen.getByText(s.held('Rs 60,000')));
      expect(screen.getByText(p.remaining('Rs 30,000'))).toBeTruthy();
      expect(screen.getByText(s.adjustment('2026-03-10', 'Rs 30,000', '2026-03'))).toBeTruthy();
      expect(screen.getByText(s.received('Rs 90,000'))).toBeTruthy();
      const written = [...fake.docs.entries()].filter(([k]) => k.includes('/payments/')).map(([, d]) => d);
      expect(written).toContainEqual(expect.objectContaining({ target: 'charge', source: 'advance', chargeId: 'l1_2026-03', amount: 30000 }));
    });

    it('refuses more than is held and shows why', async () => {
      seedCharges();
      await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
      await waitFor(() => screen.getByText(s.agreed('Rs 90,000')));
      await receiveAdvance('10000');
      await waitFor(() => screen.getByText(s.held('Rs 10,000')));
      await fireEvent.press(screen.getByRole('button', { name: a.open }));
      await type(a.amount, '10001');
      await fireEvent.press(screen.getByRole('button', { name: a.save }));
      await waitFor(() => screen.getByText(a.error('exceeds-advance')));
      expect([...fake.docs.keys()].filter((k) => k.includes('/activity/') && fake.docs.get(k)!.type === 'advanceAdjusted')).toHaveLength(0);
    });

    it('warns live when the charge is already settled', async () => {
      seedCharges();
      fake.docs.set(`${base}/payments/c1`, { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-03', amount: 30000, method: 'cash', dateReceived: '2026-03-02', note: '', recordedBy: 'uid-1', recordedAt: 'SERVER_TS', deleted: false });
      fake.docs.set(`${base}/payments/a1`, { leaseId: 'l1', target: 'advance', amount: 90000, method: 'cash', dateReceived: '2026-02-02', note: '', recordedBy: 'uid-1', recordedAt: 'SERVER_TS', deleted: false });
      await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
      await waitFor(() => screen.getByText(s.held('Rs 90,000')));
      await fireEvent.press(screen.getByRole('button', { name: a.open }));
      await fireEvent.press(screen.getByRole('button', { name: a.charge('2026-03') }));
      await type(a.amount, '1000');
      expect(screen.getByText(a.warning({ code: 'charge-already-settled' }))).toBeTruthy();
    });

    it('offers no adjustment when nothing is held', async () => {
      seedCharges();
      await render(<AppRoot initialView="rentals" clock={fixedClock('2026-03-10')} />);
      await waitFor(() => screen.getByText(s.agreed('Rs 90,000')));
      expect(screen.queryByRole('button', { name: a.open })).toBeNull();
    });
  });
});
