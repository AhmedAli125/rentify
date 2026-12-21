/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { SignInScreen } from './SignInScreen';
import { strings } from './strings';

beforeEach(() => fake.reset());

async function fill(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText(strings.emailLabel), email);
  await fireEvent.changeText(screen.getByLabelText(strings.passwordLabel), password);
}

describe('SignInScreen', () => {
  it('signs an existing landlord in', async () => {
    fake.seedAccount('a@example.com', 'secret12', 'uid-7');
    await render(<SignInScreen />);

    await fill('a@example.com', 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: strings.signIn }));

    await waitFor(() => expect(fake.auth.getAuth().currentUser?.uid).toBe('uid-7'));
  });

  it('shows a message when the credentials are wrong', async () => {
    fake.seedAccount('a@example.com', 'secret12', 'uid-7');
    await render(<SignInScreen />);

    await fill('a@example.com', 'nope');
    await fireEvent.press(screen.getByRole('button', { name: strings.signIn }));

    await waitFor(() => expect(screen.getByText(strings.error('invalid-credentials'))).toBeTruthy());
  });

  it('switches to registration and creates an account', async () => {
    await render(<SignInScreen />);

    await fireEvent.press(screen.getByText(strings.switchToRegister));
    await fill('new@example.com', 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: strings.register }));

    await waitFor(() => expect(fake.auth.getAuth().currentUser?.email).toBe('new@example.com'));
  });

  it('does not submit an empty form', async () => {
    await render(<SignInScreen />);

    await fireEvent.press(screen.getByRole('button', { name: strings.signIn }));

    expect(screen.getByText(strings.error('invalid-email'))).toBeTruthy();
  });
});
