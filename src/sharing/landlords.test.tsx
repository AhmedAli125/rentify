/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { strings as authStrings } from '../auth/strings';
import { fixedClock } from '../platform/clock';
import { homeStrings } from '../home/strings';
import { landlordStrings as s } from './strings';

const clock = fixedClock('2026-02-10');
const mine = 'portfolios/p_uid-1';

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(mine, { createdBy: 'uid-1', memberUids: ['uid-1', 'uid-2'], members: { 'uid-1': {}, 'uid-2': {} } });
});

async function openLandlords() {
  await render(<AppRoot clock={clock} />);
  await waitFor(() => screen.getByRole('button', { name: homeStrings.landlords }));
  await fireEvent.press(screen.getByRole('button', { name: homeStrings.landlords }));
}
const activity = (path = mine) => [...fake.docs.entries()].filter(([k]) => k.startsWith(`${path}/activity/`)).map(([, d]) => d.type);

describe('the Landlords screen', () => {
  it('lists who is in the portfolio, marking you and the Creator, and lets the Creator remove another landlord', async () => {
    await openLandlords();
    await waitFor(() => expect(screen.getAllByTestId('member')).toHaveLength(2));
    expect(screen.getByText(`${s.you} (${s.creator})`)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: s.remove }));

    await waitFor(() => expect(fake.docs.get(mine)!.memberUids).toEqual(['uid-1']));
    expect(activity()).toContain('landlordRemoved');
  });

  it('invites a landlord who has signed up, shows the pending invite, and can withdraw it', async () => {
    fake.docs.set('userEmails/bob@example.com', { uid: 'uid-3' });
    await openLandlords();
    await waitFor(() => screen.getByLabelText(s.email));

    await fireEvent.changeText(screen.getByLabelText(s.email), 'Bob@example.com');
    await fireEvent.press(screen.getByRole('button', { name: s.send }));
    await waitFor(() => expect(screen.getAllByTestId('sent-invite')).toHaveLength(1));
    expect(fake.docs.get(`${mine}/invites/uid-3`)).toMatchObject({ status: 'pending', invitedBy: 'uid-1' });

    await fireEvent.press(screen.getByRole('button', { name: s.withdraw }));
    await waitFor(() => expect(screen.queryAllByTestId('sent-invite')).toHaveLength(0));
    expect(activity()).toEqual(expect.arrayContaining(['landlordInvited', 'inviteRevoked']));
  });

  it('says so when nobody has signed up with that email', async () => {
    await openLandlords();
    await waitFor(() => screen.getByLabelText(s.email));
    await fireEvent.changeText(screen.getByLabelText(s.email), 'nobody@example.com');
    await fireEvent.press(screen.getByRole('button', { name: s.send }));

    await waitFor(() => screen.getByText(s.error('not-signed-up')));
  });

  it('accepting an invitation opens the shared portfolio, not the landlord\'s own empty one', async () => {
    fake.docs.set('portfolios/shared', { createdBy: 'uid-9', memberUids: ['uid-9'], members: { 'uid-9': {} } });
    fake.docs.set('portfolios/shared/invites/uid-1', { inviteeUid: 'uid-1', email: 'a@example.com', invitedBy: 'uid-9', status: 'pending' });
    fake.docs.set('portfolios/shared/properties/pr1', { address: 'Shared House' });
    fake.docs.set('portfolios/shared/units/u1', { propertyId: 'pr1', name: '', implicit: true });
    fake.docs.set(mine, { createdBy: 'uid-1', memberUids: ['uid-1'], members: { 'uid-1': {} } });
    await openLandlords();
    await waitFor(() => screen.getByRole('button', { name: s.accept }));

    await fireEvent.press(screen.getByRole('button', { name: s.accept }));

    await waitFor(() => screen.getByText('Shared House'));
    expect(fake.docs.get('portfolios/shared')!.memberUids).toEqual(['uid-9', 'uid-1']);
    expect(activity('portfolios/shared')).toEqual(['inviteAccepted']);
  });

  it('a landlord who is not the Creator can leave, and goes back to their own portfolio', async () => {
    fake.docs.set(mine, { createdBy: 'uid-1', memberUids: ['uid-1'], members: { 'uid-1': {} } });
    fake.docs.set('portfolios/shared', { createdBy: 'uid-9', memberUids: ['uid-9', 'uid-1'], members: { 'uid-9': {}, 'uid-1': {} } });
    fake.docs.set('portfolios/shared/properties/pr1', { address: 'Shared House' });
    fake.docs.set('portfolios/shared/units/u1', { propertyId: 'pr1', name: '', implicit: true });
    await openLandlords();
    await waitFor(() => screen.getByRole('button', { name: s.leave }));

    await fireEvent.press(screen.getByRole('button', { name: s.leave }));

    await waitFor(() => screen.getByText(homeStrings.empty));
    expect(fake.docs.get('portfolios/shared')!.memberUids).toEqual(['uid-9']);
  });
});

describe('signing out', () => {
  it('is refused while offline writes have not synced, and says why', async () => {
    fake.docs.set(mine, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
    fake.setPendingWrites(true);
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByRole('button', { name: authStrings.signOut }));

    await fireEvent.press(screen.getByRole('button', { name: authStrings.signOut }));

    await waitFor(() => screen.getByText(authStrings.error('unsynced-writes')), { timeout: 6000 });
    expect(fake.calls).not.toContain('signOut');
  }, 10000);
});
