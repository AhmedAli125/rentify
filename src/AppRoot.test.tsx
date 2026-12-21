/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from './test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('./test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('./test/fakeFirebase').__fake().firestore);

import { AppRoot } from './AppRoot';
import { strings } from './auth/strings';

beforeEach(() => fake.reset());

describe('AppRoot', () => {
  it('shows sign in when signed out', async () => {
    await render(<AppRoot initialView="rentals" />);

    await waitFor(() => expect(screen.getByRole('button', { name: strings.signIn })).toBeTruthy());
  });

  it('goes straight to the portfolio when a session already exists (no network needed)', async () => {
    fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
    fake.docs.set('portfolios/p_uid-1', { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });

    await render(<AppRoot initialView="rentals" />);

    await waitFor(() => expect(screen.getByText(strings.landed)).toBeTruthy());
  });

  it('sign out returns to the sign-in screen and clears cached data', async () => {
    fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
    await render(<AppRoot initialView="rentals" />);
    await waitFor(() => expect(screen.getByText(strings.landed)).toBeTruthy());

    await fireEvent.press(screen.getByRole('button', { name: strings.signOut }));

    await waitFor(() => expect(screen.getByRole('button', { name: strings.signIn })).toBeTruthy());
    expect(fake.docs.size).toBe(0);
  });

  it('keeps two landlords apart: the second signs in to an empty portfolio of their own', async () => {
    fake.docs.set('portfolios/p_uid-1', { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
    fake.seedAccount('b@example.com', 'secret12', 'uid-2');
    await render(<AppRoot initialView="rentals" />);
    await waitFor(() => screen.getByRole('button', { name: strings.signIn }));

    await fireEvent.changeText(screen.getByLabelText(strings.emailLabel), 'b@example.com');
    await fireEvent.changeText(screen.getByLabelText(strings.passwordLabel), 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: strings.signIn }));

    await waitFor(() => expect(screen.getByText(strings.landed)).toBeTruthy());
    expect(fake.docs.has('portfolios/p_uid-2')).toBe(true);
    expect(fake.docs.get('portfolios/p_uid-2')?.memberUids).toEqual(['uid-2']);
  });

  it('offers a retry when the portfolio cannot be opened', async () => {
    fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
    jest.spyOn(jest.requireMock('@react-native-firebase/firestore'), 'getDocs').mockRejectedValueOnce(new Error('x'));

    await render(<AppRoot initialView="rentals" />);

    await waitFor(() => expect(screen.getByText(strings.portfolioError)).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: strings.retry }));
    await waitFor(() => expect(screen.getByText(strings.landed)).toBeTruthy());
  });
});
