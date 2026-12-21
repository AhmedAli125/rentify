import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { rulesEnv } from './testEnv';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await rulesEnv('sharing');
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const as = (uid: string, email = `${uid}@example.com`) => env.authenticatedContext(uid, { email }).firestore();

const pendingInvite = (inviteeUid: string, invitedBy = 'alice') => ({
  inviteeUid,
  email: `${inviteeUid}@example.com`,
  invitedBy,
  status: 'pending',
  createdAt: 1,
});

// alice created pA and invited nobody yet; bob and carol have signed up (directory entries).
async function seed(extraMembers: string[] = []) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const uids = ['alice', ...extraMembers];
    await setDoc(doc(db, 'portfolios/pA'), {
      name: 'P',
      createdBy: 'alice',
      memberUids: uids,
      members: Object.fromEntries(uids.map((u) => [u, { joinedAt: 1 }])),
      createdAt: 1,
    });
    await setDoc(doc(db, 'portfolios/pA/units/u1'), { name: 'Unit' });
    for (const u of ['alice', 'bob', 'carol']) {
      await setDoc(doc(db, `userEmails/${u}@example.com`), { uid: u });
    }
  });
}

describe('user directory (who has signed up)', () => {
  it('a landlord publishes their own email -> uid entry', async () => {
    await assertSucceeds(setDoc(doc(as('bob'), 'userEmails/bob@example.com'), { uid: 'bob' }));
  });

  it("cannot publish an entry for someone else's email or claim another uid", async () => {
    const db = as('bob');
    await assertFails(setDoc(doc(db, 'userEmails/carol@example.com'), { uid: 'bob' }));
    await assertFails(setDoc(doc(db, 'userEmails/bob@example.com'), { uid: 'carol' }));
  });

  it('can be looked up by exact email when signed in, never listed', async () => {
    await seed();
    const db = as('alice');
    await assertSucceeds(getDoc(doc(db, 'userEmails/bob@example.com')));
    await assertFails(getDocs(query(collectionGroup(db, 'userEmails'))));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'userEmails/bob@example.com')));
  });
});

describe('inviting', () => {
  beforeEach(() => seed());

  it('a landlord invites someone who has signed up', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
  });

  it('cannot invite someone who has not signed up', async () => {
    await assertFails(setDoc(doc(as('alice'), 'portfolios/pA/invites/dave'), pendingInvite('dave')));
  });

  it('cannot attach an invite to an email that belongs to a different uid', async () => {
    const forged = { ...pendingInvite('bob'), email: 'carol@example.com' };
    await assertFails(setDoc(doc(as('alice'), 'portfolios/pA/invites/bob'), forged));
  });

  it('a non-member cannot invite into the portfolio', async () => {
    await assertFails(setDoc(doc(as('carol'), 'portfolios/pA/invites/bob'), pendingInvite('bob', 'carol')));
  });

  it('cannot invite an existing member', async () => {
    await seed(['bob']);
    await assertFails(setDoc(doc(as('alice'), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
  });

  it('an invite is born pending and cannot pre-grant itself', async () => {
    await assertFails(setDoc(doc(as('alice'), 'portfolios/pA/invites/bob'), { ...pendingInvite('bob'), status: 'accepted' }));
  });

  it('the invitee sees their own invite but nobody else does', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
    await assertSucceeds(getDoc(doc(as('bob'), 'portfolios/pA/invites/bob')));
    await assertFails(getDoc(doc(as('carol'), 'portfolios/pA/invites/bob')));
    const mine = await assertSucceeds(getDocs(query(collectionGroup(as('bob'), 'invites'), where('inviteeUid', '==', 'bob'))));
    expect(mine.docs.map((d) => d.ref.path)).toEqual(['portfolios/pA/invites/bob']);
    await assertFails(getDocs(query(collectionGroup(as('carol'), 'invites'), where('inviteeUid', '==', 'bob'))));
  });

  it('a pending invite grants no access to the portfolio', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
    const db = as('bob');
    await assertFails(getDoc(doc(db, 'portfolios/pA')));
    await assertFails(getDoc(doc(db, 'portfolios/pA/units/u1')));
    await assertFails(setDoc(doc(db, 'portfolios/pA/units/u2'), { name: 'x' }));
  });

  it('a landlord can revoke a pending invite', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
    await assertSucceeds(deleteDoc(doc(as('alice'), 'portfolios/pA/invites/bob')));
    await assertFails(deleteDoc(doc(as('carol'), 'portfolios/pA/invites/bob')));
  });
});

describe('accepting', () => {
  beforeEach(async () => {
    await seed();
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
  });

  const accept = (uid: string) => {
    const db = as(uid);
    const batch = writeBatch(db);
    batch.update(doc(db, 'portfolios/pA'), { memberUids: arrayUnion(uid), [`members.${uid}`]: { joinedAt: 2 } });
    batch.delete(doc(db, `portfolios/pA/invites/${uid}`));
    return batch.commit();
  };

  it('the invitee joins on acceptance and then has identical powers', async () => {
    await assertSucceeds(accept('bob'));
    const db = as('bob');
    await assertSucceeds(getDoc(doc(db, 'portfolios/pA/units/u1')));
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/units/u2'), { name: 'bob made this' }));
    await assertSucceeds(updateDoc(doc(db, 'portfolios/pA'), { name: 'renamed by bob' }));
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/invites/carol'), pendingInvite('carol', 'bob')));
  });

  it('cannot join without an invite', async () => {
    await assertFails(accept('carol'));
  });

  it('cannot join by being added by an existing member without acceptance', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'portfolios/pA'), { memberUids: arrayUnion('carol'), 'members.carol': { joinedAt: 2 } }));
    await assertFails(updateDoc(doc(as('alice'), 'portfolios/pA'), { memberUids: arrayUnion('bob'), 'members.bob': { joinedAt: 2 } }));
  });

  it('an invitee cannot add anyone but themselves', async () => {
    const db = as('bob');
    await assertFails(updateDoc(doc(db, 'portfolios/pA'), { memberUids: arrayUnion('bob', 'carol'), 'members.bob': {}, 'members.carol': {} }));
  });

  it('an invitee can decline', async () => {
    await assertSucceeds(deleteDoc(doc(as('bob'), 'portfolios/pA/invites/bob')));
  });

  it('a revoked invite can no longer be accepted', async () => {
    await deleteDoc(doc(as('alice'), 'portfolios/pA/invites/bob'));
    await assertFails(
      updateDoc(doc(as('bob'), 'portfolios/pA'), { memberUids: arrayUnion('bob'), 'members.bob': { joinedAt: 2 } }),
    );
  });
});

describe('activity written by the sharing commands', () => {
  const event = (uid: string, type: string, extra: object = {}) => ({ type, by: uid, at: serverTimestamp(), ...extra });

  beforeEach(async () => {
    await seed(['carol']);
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pA/invites/bob'), pendingInvite('bob')));
  });

  it('the invitee may log their acceptance in the same batch that makes them a member', async () => {
    const db = as('bob');
    const batch = writeBatch(db);
    batch.update(doc(db, 'portfolios/pA'), { memberUids: arrayUnion('bob'), 'members.bob': { joinedAt: 2 } });
    batch.delete(doc(db, 'portfolios/pA/invites/bob'));
    batch.set(doc(collection(db, 'portfolios/pA/activity')), event('bob', 'inviteAccepted'));
    await assertSucceeds(batch.commit());
  });

  it('a non-member cannot write activity unless the same batch makes them a member', async () => {
    await assertFails(setDoc(doc(as('bob'), 'portfolios/pA/activity/x'), event('bob', 'inviteAccepted')));
    await assertFails(setDoc(doc(as('dave'), 'portfolios/pA/activity/x'), event('dave', 'inviteAccepted')));
  });

  it('an invitee may log declining, only while the invite exists, and only as a decline', async () => {
    const db = as('bob');
    const batch = writeBatch(db);
    batch.delete(doc(db, 'portfolios/pA/invites/bob'));
    batch.set(doc(collection(db, 'portfolios/pA/activity')), event('bob', 'inviteDeclined'));
    await assertSucceeds(batch.commit());

    await assertFails(setDoc(doc(as('bob'), 'portfolios/pA/activity/y'), event('bob', 'inviteDeclined'))); // invite is gone
  });

  it('an invitee cannot use their invite to write other kinds of activity', async () => {
    await assertFails(setDoc(doc(as('bob'), 'portfolios/pA/activity/z'), event('bob', 'paymentRecorded')));
  });

  it('a member logs leaving in the batch that removes them', async () => {
    const db = as('carol');
    const batch = writeBatch(db);
    batch.update(doc(db, 'portfolios/pA'), { memberUids: arrayRemove('carol'), 'members.carol': deleteField() });
    batch.set(doc(collection(db, 'portfolios/pA/activity')), event('carol', 'landlordLeft', { targetUid: 'carol' }));
    await assertSucceeds(batch.commit());
  });
});

describe('removing and leaving', () => {
  beforeEach(() => seed(['bob', 'carol']));

  const remove = (actor: string, target: string) =>
    updateDoc(doc(as(actor), 'portfolios/pA'), { memberUids: arrayRemove(target), [`members.${target}`]: deleteField() });

  it('a non-creator may leave voluntarily and then loses all access', async () => {
    await assertSucceeds(remove('bob', 'bob'));
    const db = as('bob');
    await assertFails(getDoc(doc(db, 'portfolios/pA')));
    await assertFails(getDoc(doc(db, 'portfolios/pA/units/u1')));
    await assertFails(setDoc(doc(db, 'portfolios/pA/units/u2'), { name: 'x' }));
    await assertSucceeds(getDoc(doc(as('carol'), 'portfolios/pA/units/u1')));
  });

  it('a removed landlord loses access to the portfolio and its records', async () => {
    const bob = as('bob');
    await assertSucceeds(getDoc(doc(bob, 'portfolios/pA/units/u1')));
    await assertSucceeds(remove('carol', 'bob'));
    await assertFails(getDoc(doc(bob, 'portfolios/pA')));
    await assertFails(getDoc(doc(bob, 'portfolios/pA/units/u1')));
    await assertFails(updateDoc(doc(bob, 'portfolios/pA/units/u1'), { name: 'x' }));
  });

  it('the creator cannot be removed by another landlord', async () => {
    await assertFails(remove('bob', 'alice'));
    await assertFails(updateDoc(doc(as('bob'), 'portfolios/pA'), { memberUids: ['bob', 'carol'], 'members.alice': deleteField() }));
  });

  it('the creator cannot leave without transferring creator status', async () => {
    await assertFails(remove('alice', 'alice'));
  });

  it('the creator can transfer creator status, then leave', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'portfolios/pA'), { createdBy: 'bob' }));
    await assertSucceeds(remove('alice', 'alice'));
    await assertFails(getDoc(doc(as('alice'), 'portfolios/pA')));
    await assertFails(remove('carol', 'bob')); // bob is now the creator
  });

  it('only the creator can transfer creator status, and only to a member', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'portfolios/pA'), { createdBy: 'bob' }));
    await assertFails(updateDoc(doc(as('alice'), 'portfolios/pA'), { createdBy: 'dave' }));
  });

  it('cannot remove several landlords in one write or change membership while renaming', async () => {
    await assertFails(
      updateDoc(doc(as('bob'), 'portfolios/pA'), { memberUids: ['alice'], 'members.bob': deleteField(), 'members.carol': deleteField() }),
    );
  });

  it('memberUids and members cannot drift apart', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'portfolios/pA'), { memberUids: arrayRemove('carol') }));
  });
});
