// Ticket 19: whole-ruleset audit. Every collection against the SPEC invariants table; negatives first.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

import { rulesEnv } from './testEnv';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await rulesEnv('audit');
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const portfolioFor = (uid: string, extra: string[] = []) => ({
  name: 'Portfolio',
  createdBy: uid,
  memberUids: [uid, ...extra],
  members: Object.fromEntries([uid, ...extra].map((u) => [u, { joinedAt: 1 }])),
  createdAt: 1,
});
const lease = (over: object = {}) => ({
  tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: null,
  rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], advanceAgreed: 60000, advanceNonRefundable: false, deleted: false, ...over,
});
// One Firestore instance per identity per test (batches need refs from the same instance).
const dbs = new Map<string, ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>>();
beforeEach(() => dbs.clear());
const as = (uid: string) => {
  if (!dbs.has(uid)) dbs.set(uid, uid === '' ? env.unauthenticatedContext().firestore() : env.authenticatedContext(uid).firestore());
  return dbs.get(uid)!;
};
const alice = () => as('alice');
const bob = () => as('bob');
const anon = () => as('');

// pA is Alice's, pB is Bob's; each has one document in every known collection.
const COLLECTIONS: Record<string, object> = {
  properties: { address: 'x' },
  units: { propertyId: 'pr1', name: '', implicit: true },
  tenants: { name: 'T' },
  leases: lease(),
  charges: { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 30000, deleted: false },
  payments: { leaseId: 'l1', target: 'advance', amount: 100, method: 'cash', dateReceived: '2026-01-02', recordedBy: 'alice', recordedAt: 1 },
  settlements: { leaseId: 'l1' },
  activity: { type: 'x', by: 'alice', at: 1 },
};
const ids: Record<string, string> = { charges: 'l1_2026-01', payments: 'pay1', settlements: 'l1' };
const docId = (c: string) => ids[c] ?? 'd1';

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, owner] of [['pA', 'alice'], ['pB', 'bob']] as const) {
      await setDoc(doc(db, `portfolios/${p}`), portfolioFor(owner));
      for (const [c, data] of Object.entries(COLLECTIONS)) await setDoc(doc(db, `portfolios/${p}/${c}/${docId(c)}`), data);
      await setDoc(doc(db, `portfolios/${p}/invites/carol`), { inviteeUid: 'carol', email: 'carol@example.com', invitedBy: owner, status: 'pending', createdAt: 1 });
    }
  });
}

describe('confinement to the landlord\'s own portfolios', () => {
  beforeEach(seed);

  it('another landlord and a signed-out user cannot read, write, delete or list any collection of a portfolio', async () => {
    for (const c of [...Object.keys(COLLECTIONS), 'invites']) {
      const id = c === 'invites' ? 'dave' : docId(c);
      for (const db of [bob(), anon()]) {
        await assertFails(getDoc(doc(db, `portfolios/pA/${c}/${id}`)));
        await assertFails(getDocs(collection(db, `portfolios/pA/${c}`)));
        await assertFails(setDoc(doc(db, `portfolios/pA/${c}/new1`), { x: 1 }));
        await assertFails(deleteDoc(doc(db, `portfolios/pA/${c}/${id}`)));
      }
    }
  });

  it('cannot reach another portfolio by a collection-group query', async () => {
    for (const c of ['properties', 'units', 'tenants', 'leases', 'charges', 'payments', 'settlements', 'activity']) {
      await assertFails(getDocs(collectionGroup(alice(), c)));
    }
    await assertFails(getDocs(collectionGroup(alice(), 'invites'))); // unfiltered enumeration
    await assertFails(getDocs(query(collectionGroup(alice(), 'invites'), where('inviteeUid', '==', 'carol'))));
    await assertSucceeds(getDocs(query(collectionGroup(as('carol'), 'invites'), where('inviteeUid', '==', 'carol'))));
  });

  it('refuses collections the app does not use, so nothing hides outside the audited set', async () => {
    await assertFails(setDoc(doc(alice(), 'portfolios/pA/misc/x'), { x: 1 }));
    await assertFails(getDoc(doc(alice(), 'portfolios/pA/misc/x')));
    await assertFails(setDoc(doc(alice(), 'portfolios/pA/charges/l1_2026-01/nested/x'), { x: 1 }));
    await assertFails(setDoc(doc(alice(), 'rootCollection/x'), { x: 1 }));
  });

  it('the portfolio list is limited to portfolios the member belongs to', async () => {
    const snap = await assertSucceeds(getDocs(query(collection(alice(), 'portfolios'), where('memberUids', 'array-contains', 'alice'))));
    expect(snap.docs.map((d) => d.id)).toEqual(['pA']);
    await assertFails(getDocs(collection(alice(), 'portfolios')));
    await assertFails(getDocs(query(collection(alice(), 'portfolios'), where('memberUids', 'array-contains', 'bob'))));
  });
});

describe('nothing financial is hard-deleted', () => {
  beforeEach(seed);
  it('refuses a hard delete of every financial collection, the portfolio, tenants and the trail', async () => {
    for (const c of ['leases', 'charges', 'payments', 'settlements', 'activity', 'tenants']) {
      await assertFails(deleteDoc(doc(alice(), `portfolios/pA/${c}/${docId(c)}`)));
    }
    await assertFails(deleteDoc(doc(alice(), 'portfolios/pA')));
  });
  it('refuses a delete issued inside a batch too', async () => {
    const batch = writeBatch(alice());
    batch.delete(doc(alice(), 'portfolios/pA/payments/pay1'));
    await assertFails(batch.commit());
  });
});

describe('leases: shape and immutable identity', () => {
  beforeEach(seed);
  const create = (data: object) => setDoc(doc(alice(), 'portfolios/pA/leases/new'), data);

  it('accepts the shape the add-rental command writes', async () => {
    await assertSucceeds(create(lease()));
  });
  it('refuses a lease with no units, no tenant, a bad start date or no rent period', async () => {
    await assertFails(create(lease({ unitIds: [] })));
    await assertFails(create(lease({ unitIds: 'u1' })));
    await assertFails(create(lease({ tenantId: 5 })));
    await assertFails(create(lease({ startDate: 'tomorrow' })));
    await assertFails(create(lease({ rentPeriods: [] })));
    await assertFails(create(lease({ rentPeriods: [{ effectiveFrom: '2026-01', amount: 1.5 }] })));
    await assertFails(create(lease({ rentPeriods: [{ effectiveFrom: '2026-01', amount: 0 }] })));
  });
  it('refuses a lease born already ended or deleted-flag junk', async () => {
    await assertFails(create(lease({ deleted: 'no' })));
    await assertFails(create(lease({ endDate: 'soon' })));
  });
  it('refuses rewriting who or what the lease is for: tenant, units, start date, advance agreed', async () => {
    const ref = doc(alice(), 'portfolios/pA/leases/d1');
    await assertFails(updateDoc(ref, { tenantId: 't2' }));
    await assertFails(updateDoc(ref, { unitIds: ['u2'] }));
    await assertFails(updateDoc(ref, { startDate: '2025-01-01' }));
    await assertFails(updateDoc(ref, { advanceAgreed: 1 }));
    await assertFails(updateDoc(ref, { surprise: true }));
  });
  it('still allows the fields the commands touch', async () => {
    const ref = doc(alice(), 'portfolios/pA/leases/d1');
    await assertSucceeds(updateDoc(ref, { endDate: '2026-12-31' }));
    await assertSucceeds(updateDoc(ref, { deleted: true }));
    await assertSucceeds(updateDoc(ref, { advanceNonRefundable: true }));
    await assertSucceeds(updateDoc(ref, { expectedPayDayOverride: 5 }));
  });
});

describe('settlement needs an ended lease', () => {
  beforeEach(seed);
  const record = (leaseId: string) => ({
    leaseId, settledOn: '2026-04-10', settledBy: 'alice', settledAt: serverTimestamp(),
    advanceHeld: 0, arrears: 0, deductions: [], deductionChargeIds: [], deductionsTotal: 0,
    owed: 0, appliedFromAdvance: 0, net: 0, refund: 0, forfeited: 0, tenantOwes: 0, nonRefundable: false,
  });
  const seedLeases = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'portfolios/pA/leases/open'), lease());
      await setDoc(doc(db, 'portfolios/pA/leases/ended'), lease({ endDate: '2026-03-31' }));
      await setDoc(doc(db, 'portfolios/pA/leases/gone'), lease({ endDate: '2026-03-31', deleted: true }));
    });

  it('refuses a settlement for a lease that does not exist, still runs open-ended, or was deleted', async () => {
    await seedLeases();
    await assertFails(setDoc(doc(alice(), 'portfolios/pA/settlements/ghost'), record('ghost')));
    await assertFails(setDoc(doc(alice(), 'portfolios/pA/settlements/open'), record('open')));
    await assertFails(setDoc(doc(alice(), 'portfolios/pA/settlements/gone'), record('gone')));
  });
  it('accepts a settlement for an ended lease', async () => {
    await seedLeases();
    await assertSucceeds(setDoc(doc(alice(), 'portfolios/pA/settlements/ended'), record('ended')));
  });
});

describe('invites: member-created, addressee-accepted', () => {
  beforeEach(seed);
  it('an invite cannot be edited after it is made, by anyone', async () => {
    await assertFails(updateDoc(doc(alice(), 'portfolios/pA/invites/carol'), { status: 'accepted' }));
    await assertFails(updateDoc(doc(as('carol'), 'portfolios/pA/invites/carol'), { status: 'accepted' }));
  });
  it('a stranger cannot revoke or decline someone else\'s invite', async () => {
    await assertFails(deleteDoc(doc(bob(), 'portfolios/pA/invites/carol')));
    await assertFails(deleteDoc(doc(as('dave'), 'portfolios/pA/invites/carol')));
  });
  it('a member of another portfolio cannot read this portfolio\'s invites', async () => {
    await assertFails(getDoc(doc(bob(), 'portfolios/pA/invites/carol')));
  });
});
