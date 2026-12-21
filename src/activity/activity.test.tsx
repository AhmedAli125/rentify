/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { activityStrings as s } from './strings';

const base = 'portfolios/p_uid-1';
const at = (ms: number) => ({ toMillis: () => ms });

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1', 'uid-2'], members: {} });
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-02-01', endDate: null, advanceAgreed: 0, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-02', amount: 30000 }],
  });
  fake.docs.set(`${base}/payments/pay1`, {
    leaseId: 'l1', target: 'advance', amount: 5000, method: 'cash', dateReceived: '2026-02-03', note: '', recordedBy: 'uid-1', deleted: true,
  });
  fake.docs.set(`${base}/activity/e1`, { type: 'paymentRecorded', by: 'uid-1', at: at(1000), paymentId: 'pay1', leaseId: 'l1', amount: 5000 });
  fake.docs.set(`${base}/activity/e2`, { type: 'paymentDeleted', by: 'uid-2', at: at(2000), paymentId: 'pay1' });
});

async function openFeed() {
  await render(<AppRoot initialView="rentals" clock={fixedClock('2026-02-10')} />);
  await waitFor(() => screen.getByRole('button', { name: s.open }));
  await fireEvent.press(screen.getByRole('button', { name: s.open }));
}

describe('activity feed', () => {
  it('lists every landlord\'s activity newest first, naming who did it', async () => {
    await openFeed();
    const rows = await waitFor(() => {
      const r = screen.getAllByTestId('activity-row');
      expect(r).toHaveLength(2);
      return r;
    });
    expect(within(rows[0]).getByText(s.describe('paymentDeleted', null, 'payment'))).toBeTruthy();
    expect(within(rows[0]).getByText(s.actor(false))).toBeTruthy();
    expect(within(rows[1]).getByText(s.describe('paymentRecorded', 5000, 'payment'))).toBeTruthy();
    expect(within(rows[1]).getByText(s.actor(true))).toBeTruthy();
  });

  it('restores a deleted payment, keeps the data, and records the restore (offline)', async () => {
    await openFeed();
    await waitFor(() => screen.getByRole('button', { name: s.restore }));
    await fireEvent.press(screen.getByRole('button', { name: s.restore }));

    await waitFor(() => expect(fake.docs.get(`${base}/payments/pay1`)).toMatchObject({ deleted: false, amount: 5000 }));
    await waitFor(() => expect(screen.getAllByTestId('activity-row')).toHaveLength(3));
    expect(within(screen.getAllByTestId('activity-row')[0]).getByText(s.describe('recordRestored', null, 'payment'))).toBeTruthy();
    expect(within(screen.getAllByTestId('activity-row')[0]).getByText(s.actor(true))).toBeTruthy();
    expect(screen.queryByRole('button', { name: s.restore })).toBeNull();
    expect(screen.getByText(s.offline)).toBeTruthy();
  });

  it('shows an empty state', async () => {
    fake.docs.delete(`${base}/activity/e1`);
    fake.docs.delete(`${base}/activity/e2`);
    await openFeed();
    await waitFor(() => screen.getByText(s.empty));
  });

  it('names an advance adjustment rather than showing a generic change (ticket 13)', async () => {
    fake.docs.set(`${base}/activity/e3`, { type: 'advanceAdjusted', by: 'uid-1', at: at(3000), paymentId: 'pay1', leaseId: 'l1', chargeId: 'l1_2026-02', amount: 30000 });
    await openFeed();
    await waitFor(() => screen.getByText(s.describe('advanceAdjusted', 30000, null)));
    expect(s.describe('advanceAdjusted', 30000, null)).not.toBe(s.describe('nope', null, null));
  });
});

describe('sharing events', () => {
  it.each(['landlordInvited', 'inviteAccepted', 'inviteDeclined', 'inviteRevoked', 'landlordRemoved', 'landlordLeft', 'creatorTransferred'])('%s has its own wording', (type) => {
    expect(s.describe(type, null, null)).not.toBe(s.describe('nope', null, null));
  });
});
