/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { register } from '../auth/authCommands';
import {
  acceptInvite,
  inviteLandlord,
  leavePortfolio,
  listMyInvites,
  removeLandlord,
  revokeInvite,
  transferCreator,
} from './sharingCommands';

const seedPortfolio = (members: string[] = ['alice']) =>
  fake.docs.set('portfolios/pA', {
    createdBy: 'alice',
    memberUids: members,
    members: Object.fromEntries(members.map((m) => [m, {}])),
  });

beforeEach(() => {
  fake.reset();
});

describe('directory', () => {
  it('registering publishes the landlord to the email directory, lowercased', async () => {
    const uid = await register(' Bob@Example.com ', 'secret12');

    expect(fake.docs.get('userEmails/bob@example.com')).toEqual({ uid });
  });
});

describe('inviteLandlord', () => {
  beforeEach(() => {
    seedPortfolio();
    fake.docs.set('userEmails/bob@example.com', { uid: 'bob' });
  });

  it('creates a pending invite keyed by the invitee uid', async () => {
    await inviteLandlord('pA', 'alice', 'Bob@example.com');

    expect(fake.docs.get('portfolios/pA/invites/bob')).toMatchObject({
      inviteeUid: 'bob',
      email: 'bob@example.com',
      invitedBy: 'alice',
      status: 'pending',
    });
    expect(fake.docs.get('portfolios/pA')!.memberUids).toEqual(['alice']); // no access yet
  });

  it('refuses someone who has not signed up', async () => {
    await expect(inviteLandlord('pA', 'alice', 'nobody@example.com')).rejects.toMatchObject({ code: 'not-signed-up' });
    expect([...fake.docs.keys()].some((k) => k.includes('/invites/'))).toBe(false);
  });
});

describe('acceptInvite', () => {
  beforeEach(async () => {
    seedPortfolio();
    fake.docs.set('userEmails/bob@example.com', { uid: 'bob' });
    await inviteLandlord('pA', 'alice', 'bob@example.com');
  });

  it('lists the invitee’s pending invites across portfolios', async () => {
    expect(await listMyInvites('bob')).toEqual([expect.objectContaining({ portfolioId: 'pA', invitedBy: 'alice' })]);
    expect(await listMyInvites('carol')).toEqual([]);
  });

  it('adds the invitee as a member and consumes the invite', async () => {
    await acceptInvite('pA', 'bob');

    const p = fake.docs.get('portfolios/pA')!;
    expect(p.memberUids).toEqual(['alice', 'bob']);
    expect(Object.keys(p.members)).toEqual(['alice', 'bob']);
    expect(fake.docs.has('portfolios/pA/invites/bob')).toBe(false);
  });

  it('a revoked invite disappears from the invitee', async () => {
    await revokeInvite('pA', 'bob');

    expect(await listMyInvites('bob')).toEqual([]);
  });
});

describe('leaving and removing', () => {
  beforeEach(() => seedPortfolio(['alice', 'bob', 'carol']));

  it('a landlord leaves', async () => {
    await leavePortfolio('pA', 'bob');

    const p = fake.docs.get('portfolios/pA')!;
    expect(p.memberUids).toEqual(['alice', 'carol']);
    expect(Object.keys(p.members)).toEqual(['alice', 'carol']);
  });

  it('a landlord removes another', async () => {
    await removeLandlord('pA', 'carol');

    expect(fake.docs.get('portfolios/pA')!.memberUids).toEqual(['alice', 'bob']);
  });

  it('the creator is refused locally with a clear code, before any write', async () => {
    await expect(leavePortfolio('pA', 'alice')).rejects.toMatchObject({ code: 'creator-cannot-leave' });
    await expect(removeLandlord('pA', 'alice')).rejects.toMatchObject({ code: 'creator-cannot-leave' });
    expect(fake.docs.get('portfolios/pA')!.memberUids).toEqual(['alice', 'bob', 'carol']);
  });

  it('after transferring creator status the former creator can leave', async () => {
    await transferCreator('pA', 'bob');
    await leavePortfolio('pA', 'alice');

    const p = fake.docs.get('portfolios/pA')!;
    expect(p.createdBy).toBe('bob');
    expect(p.memberUids).toEqual(['bob', 'carol']);
  });
});
