/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports -- test double for native modules */
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { register, signOut } from './authCommands';
import { useSession } from './useSession';

beforeEach(() => fake.reset());

describe('useSession', () => {
  it('reports signed out when there is no session', async () => {
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
  });

  it('restores a persisted session into its portfolio on relaunch', async () => {
    fake.docs.set('portfolios/p_uid-1', { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
    fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });

    const { result } = await renderHook(() => useSession());

    await waitFor(() => expect(result.current).toEqual({ status: 'ready', uid: 'uid-1', portfolioId: 'p_uid-1' }));
  });

  it('lands a newly registered landlord in a fresh portfolio', async () => {
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.status).toBe('signedOut'));

    await act(() => register('new@example.com', 'secret12'));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(fake.docs.get(`portfolios/${(result.current as any).portfolioId}`)?.createdBy).toBe('uid-1');
  });

  it('returns to signed out after sign out', async () => {
    const { result } = await renderHook(() => useSession());
    await act(() => register('new@example.com', 'secret12'));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(() => signOut());

    await waitFor(() => expect(result.current.status).toBe('signedOut'));
  });

  it('reports an error rather than hanging when the portfolio cannot be opened', async () => {
    fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
    const firestore = jest.requireMock('@react-native-firebase/firestore');
    jest.spyOn(firestore, 'getDocs').mockRejectedValueOnce(new Error('unavailable'));

    const { result } = await renderHook(() => useSession());

    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});
