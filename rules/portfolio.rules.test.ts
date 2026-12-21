import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, setLogLevel, updateDoc, where } from 'firebase/firestore';

setLogLevel('error'); // denied writes are the point; silence the SDK's warnings
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'rentify-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const portfolioFor = (uid: string) => ({
  name: 'Portfolio',
  createdBy: uid,
  memberUids: [uid],
  members: { [uid]: { joinedAt: 1 } },
  createdAt: 1,
});

// Seeds two landlords, each in their own portfolio with one unit.
async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'portfolios/pA'), portfolioFor('alice'));
    await setDoc(doc(db, 'portfolios/pA/units/u1'), { name: 'Alice unit' });
    await setDoc(doc(db, 'portfolios/pB'), portfolioFor('bob'));
    await setDoc(doc(db, 'portfolios/pB/units/u1'), { name: 'Bob unit' });
  });
}

describe('portfolio isolation', () => {
  beforeEach(seed);

  it('a member reads their own portfolio and its documents', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(getDoc(doc(db, 'portfolios/pA')));
    await assertSucceeds(getDoc(doc(db, 'portfolios/pA/units/u1')));
  });

  it('a member writes inside their own portfolio', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/units/u2'), { name: 'new' }));
  });

  it("cannot read another landlord's portfolio or documents", async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(db, 'portfolios/pB')));
    await assertFails(getDoc(doc(db, 'portfolios/pB/units/u1')));
    await assertFails(getDocs(collection(db, 'portfolios/pB/units')));
  });

  it("cannot write another landlord's portfolio or documents", async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pB/units/u2'), { name: 'x' }));
    await assertFails(setDoc(doc(db, 'portfolios/pB/units/u1'), { name: 'hijack' }));
    await assertFails(updateDoc(doc(db, 'portfolios/pB'), { name: 'hijack' }));
    await assertFails(updateDoc(doc(db, 'portfolios/pB'), { memberUids: ['bob', 'alice'] }));
  });

  it('cannot self-add to another portfolio', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(updateDoc(doc(db, 'portfolios/pB'), { memberUids: ['bob', 'alice'], 'members.alice': {} }));
  });

  it('signed-out users read and write nothing', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'portfolios/pA')));
    await assertFails(setDoc(doc(db, 'portfolios/pA/units/u2'), { name: 'x' }));
  });

  it('a member can list the portfolios they belong to, and only those', async () => {
    const db = env.authenticatedContext('alice').firestore();
    const q = query(collection(db, 'portfolios'), where('memberUids', 'array-contains', 'alice'));
    const snap = await assertSucceeds(getDocs(q));
    expect(snap.docs.map((d) => d.id)).toEqual(['pA']);
    await assertFails(getDocs(collection(db, 'portfolios')));
  });
});

describe('portfolio creation', () => {
  it('a landlord creates a portfolio recording themselves as creator and sole member', async () => {
    const db = env.authenticatedContext('carol').firestore();
    await assertSucceeds(setDoc(doc(db, 'portfolios/pC'), portfolioFor('carol')));
  });

  it("cannot create a portfolio claiming someone else as creator or adding others", async () => {
    const db = env.authenticatedContext('carol').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pX'), portfolioFor('bob')));
    await assertFails(setDoc(doc(db, 'portfolios/pY'), { ...portfolioFor('carol'), memberUids: ['carol', 'bob'] }));
  });

  it('cannot create a portfolio they are not a member of', async () => {
    const db = env.authenticatedContext('carol').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pZ'), { ...portfolioFor('carol'), memberUids: [] }));
  });

  it('a portfolio cannot be hard-deleted in v1', async () => {
    await seed();
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(deleteDoc(doc(db, 'portfolios/pA')));
  });
});

describe('rental collections (ticket 04)', () => {
  beforeEach(seed);
  const rental = ['properties/pr1', 'units/u9', 'tenants/t1', 'leases/l1', 'activity/a1'];

  it('a member creates and reads a rental across properties, units, tenants, leases and activity', async () => {
    const db = env.authenticatedContext('alice').firestore();
    for (const path of rental) {
      await assertSucceeds(setDoc(doc(db, `portfolios/pA/${path}`), { x: 1 }));
      await assertSucceeds(getDoc(doc(db, `portfolios/pA/${path}`)));
    }
  });

  it("a landlord cannot write or read another portfolio's rentals", async () => {
    const db = env.authenticatedContext('alice').firestore();
    for (const path of rental) {
      await assertFails(setDoc(doc(db, `portfolios/pB/${path}`), { x: 1 }));
    }
    await assertFails(getDocs(collection(db, 'portfolios/pB/leases')));
  });
});
