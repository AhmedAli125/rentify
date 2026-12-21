/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { ensurePortfolio, register, signIn, signOut } from './authCommands';

beforeEach(() => {
  fake.reset();
});

describe('ensurePortfolio', () => {
  it('creates a portfolio on first sign-in, recording the landlord as creator and sole member', async () => {
    const id = await ensurePortfolio('uid-1');

    const stored = fake.docs.get(`portfolios/${id}`)!;
    expect(stored.createdBy).toBe('uid-1');
    expect(stored.memberUids).toEqual(['uid-1']);
    expect(Object.keys(stored.members)).toEqual(['uid-1']);
  });

  it('reuses the portfolio the landlord already belongs to', async () => {
    const first = await ensurePortfolio('uid-1');
    const second = await ensurePortfolio('uid-1');

    expect(second).toBe(first);
    expect([...fake.docs.keys()].filter((k) => k.startsWith('portfolios/'))).toHaveLength(1);
  });

  it('opens an invited landlord into the portfolio they belong to without making a new one', async () => {
    fake.docs.set('portfolios/shared', { createdBy: 'uid-9', memberUids: ['uid-9', 'uid-1'], members: {} });

    expect(await ensurePortfolio('uid-1')).toBe('shared');
    expect(fake.docs.size).toBe(1);
  });

  it('gives a different landlord a separate portfolio', async () => {
    const a = await ensurePortfolio('uid-1');
    const b = await ensurePortfolio('uid-2');

    expect(b).not.toBe(a);
  });
});

describe('credentials', () => {
  it('registers then signs in with the same email and password', async () => {
    await register('a@example.com', 'secret12');
    await signOut();
    const uid = await signIn('a@example.com', 'secret12');

    expect(uid).toBe('uid-1');
  });

  it('rejects a wrong password with a stable error code', async () => {
    await register('a@example.com', 'secret12');

    await expect(signIn('a@example.com', 'wrong')).rejects.toMatchObject({ code: 'invalid-credentials' });
  });

  it('rejects registering an email twice', async () => {
    await register('b@example.com', 'secret12');

    await expect(register('b@example.com', 'secret12')).rejects.toMatchObject({ code: 'email-in-use' });
  });
});

describe('signOut', () => {
  it('clears cached portfolio data before signing out', async () => {
    await ensurePortfolio('uid-1');

    await signOut();

    expect(fake.docs.size).toBe(0);
    expect(fake.calls).toEqual(['terminate', 'clearPersistence', 'signOut']);
  });
});
