import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

import { rulesEnv } from './testEnv';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await rulesEnv('portfolio');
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
  const rental = ['properties/pr1', 'units/u9', 'tenants/t1', 'leases/l1'];
  const rentalDoc = (path: string) => (path.startsWith('leases/') ? { tenantId: 't1', unitIds: ['u9'], startDate: '2026-01-01', rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], endDate: null, deleted: false } : { x: 1 });

  it('a member creates and reads a rental across properties, units, tenants, and leases', async () => {
    const db = env.authenticatedContext('alice').firestore();
    for (const path of rental) {
      await assertSucceeds(setDoc(doc(db, `portfolios/pA/${path}`), rentalDoc(path)));
      await assertSucceeds(getDoc(doc(db, `portfolios/pA/${path}`)));
    }
  });

  it("a landlord cannot write or read another portfolio's rentals", async () => {
    const db = env.authenticatedContext('alice').firestore();
    for (const path of rental) {
      await assertFails(setDoc(doc(db, `portfolios/pB/${path}`), rentalDoc(path)));
    }
    await assertFails(getDocs(collection(db, 'portfolios/pB/leases')));
  });
});

describe('charges (ticket 05)', () => {
  beforeEach(seed);
  const charge = { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 30000 };
  const path = 'portfolios/pA/charges/l1_2026-01';

  it('a member creates a charge under its deterministic id and reads it', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, path), charge));
    await assertSucceeds(getDoc(doc(db, path)));
  });

  it('refuses a charge whose id is not {leaseId}_{YYYY-MM}', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/random'), charge));
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/l1_2026-02'), charge));
  });

  it('refuses malformed charges: unknown fields, fractions, wrong kind, negative override', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, path), { ...charge, extra: 1 }));
    await assertFails(setDoc(doc(db, path), { ...charge, proposedAmount: 10.5 }));
    await assertFails(setDoc(doc(db, path), { ...charge, kind: 'repair' }));
    await assertFails(setDoc(doc(db, path), { ...charge, amountOverride: -1 }));
  });

  it('a second device regenerating the same month with merge converges and keeps a typed amount', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, path), charge, { merge: true }));
    await assertSucceeds(updateDoc(doc(db, path), { amountOverride: 25000 }));
    await assertSucceeds(setDoc(doc(db, path), charge, { merge: true }));
    const snap = await getDoc(doc(db, path));
    expect(snap.data()).toMatchObject({ amountOverride: 25000, proposedAmount: 30000 });
  });

  it('a re-proposal survives a stale device regenerating the month, and must be a whole non-negative amount', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), charge);
    await assertSucceeds(updateDoc(doc(db, path), { revisedProposal: 15000 }));
    await assertSucceeds(setDoc(doc(db, path), charge, { merge: true }));
    expect((await getDoc(doc(db, path))).data()).toMatchObject({ revisedProposal: 15000 });
    await assertFails(updateDoc(doc(db, path), { revisedProposal: -1 }));
    await assertFails(updateDoc(doc(db, path), { revisedProposal: 1.5 }));
  });

  it('allows a typed amount and a soft-delete, but not moving the charge to another lease or month', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), charge);
    await assertSucceeds(updateDoc(doc(db, path), { amountOverride: 0 }));
    await assertSucceeds(updateDoc(doc(db, path), { deleted: true }));
    await assertFails(updateDoc(doc(db, path), { month: '2026-02' }));
  });

  it('is never hard-deleted', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), charge);
    await assertFails(deleteDoc(doc(db, path)));
  });

  it("a landlord cannot write or read another portfolio's charges; signed-out reads nothing", async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pB/charges/l1_2026-01'), charge));
    await assertFails(getDocs(collection(db, 'portfolios/pB/charges')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)));
  });
});

describe('manual charges (ticket 10)', () => {
  beforeEach(seed);
  const manual = { leaseId: 'l1', month: '2026-02', kind: 'repair', amount: 4500, note: 'tap', deleted: false };
  const path = 'portfolios/pA/charges/l1_repair-a1';

  it('a member creates a repair, late fee or other under {leaseId}_{kind}-{id}', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, path), manual));
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/charges/l1_late-fee-b2'), { ...manual, kind: 'late-fee' }));
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/charges/l1_other-c3'), { ...manual, kind: 'other' }));
  });

  it('refuses ids that do not match the lease and kind, or that squat on a rent id', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/random'), manual));
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/l1_late-fee-b2'), manual)); // id says late-fee, kind says repair
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/l2_repair-a1'), manual)); // another lease's prefix
    await assertFails(setDoc(doc(db, 'portfolios/pA/charges/l1_2026-02'), manual)); // would block the rent charge
  });

  it('refuses malformed manual charges: unknown field, zero, negative, fractional, missing amount', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, path), { ...manual, extra: 1 }));
    await assertFails(setDoc(doc(db, path), { ...manual, amount: 0 }));
    await assertFails(setDoc(doc(db, path), { ...manual, amount: -5 }));
    await assertFails(setDoc(doc(db, path), { ...manual, amount: 10.5 }));
    await assertFails(setDoc(doc(db, path), { leaseId: 'l1', month: '2026-02', kind: 'repair' }));
  });

  it('allows only the soft-delete flag to change afterwards; never a hard delete', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), manual);
    await assertFails(updateDoc(doc(db, path), { amount: 1 }));
    await assertFails(updateDoc(doc(db, path), { kind: 'other' }));
    await assertSucceeds(updateDoc(doc(db, path), { deleted: true }));
    await assertFails(deleteDoc(doc(db, path)));
  });

  it("is not writable or readable across portfolios", async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pB/charges/l1_repair-a1'), manual));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'portfolios/pB/charges/l1_repair-a1'), manual));
    await assertFails(getDoc(doc(db, 'portfolios/pB/charges/l1_repair-a1')));
  });
});

describe('payments (ticket 06)', () => {
  beforeEach(seed);
  const payment = { leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 10000, method: 'cash', dateReceived: '2026-01-05', note: '', recordedBy: 'alice', recordedAt: serverTimestamp(), deleted: false };
  const path = 'portfolios/pA/payments/pay1';

  it('a member records a payment as themselves and reads it', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, path), payment));
    await assertSucceeds(getDoc(doc(db, path)));
    const advance: Record<string, unknown> = { ...payment, target: 'advance' };
    delete advance.chargeId;
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/payments/pay2'), advance));
  });

  it('a member records an advance adjustment: a charge payment sourced from the advance, with no method', async () => {
    const db = env.authenticatedContext('alice').firestore();
    const { method: _method, ...rest } = payment;
    void _method;
    const adjustment = { ...rest, source: 'advance' };
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/payments/adj1'), adjustment));
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/payments/adj2'), { ...payment, source: 'cash' }));
  });

  it('refuses malformed adjustments: against the advance itself, with a method, or an unknown source', async () => {
    const db = env.authenticatedContext('alice').firestore();
    const { method: _method, ...rest } = payment;
    void _method;
    const adjustment = { ...rest, source: 'advance' };
    const { chargeId: _c, ...noCharge } = adjustment;
    void _c;
    await assertFails(setDoc(doc(db, path), { ...noCharge, target: 'advance' }));
    await assertFails(setDoc(doc(db, path), { ...adjustment, method: 'cash' }));
    await assertFails(setDoc(doc(db, path), { ...adjustment, source: 'barter' }));
    await assertFails(setDoc(doc(db, path), rest)); // cash still needs a method
    await assertFails(setDoc(doc(db, path), { ...adjustment, amount: 0 }));
    await assertFails(setDoc(doc(db, path), { ...adjustment, recordedBy: 'bob' }));
  });

  it('an adjustment can be soft-deleted but not edited', async () => {
    const db = env.authenticatedContext('alice').firestore();
    const { method: _method, ...rest } = payment;
    void _method;
    await setDoc(doc(db, path), { ...rest, source: 'advance' });
    await assertFails(updateDoc(doc(db, path), { source: 'cash' }));
    await assertSucceeds(updateDoc(doc(db, path), { deleted: true }));
  });

  it('refuses a payment recorded in someone else\'s name', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, path), { ...payment, recordedBy: 'bob' }));
  });

  it('refuses malformed payments: zero or fractional amount, unknown method or field, bad target', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, path), { ...payment, amount: 0 }));
    await assertFails(setDoc(doc(db, path), { ...payment, amount: 10.5 }));
    await assertFails(setDoc(doc(db, path), { ...payment, method: 'barter' }));
    await assertFails(setDoc(doc(db, path), { ...payment, extra: 1 }));
    await assertFails(setDoc(doc(db, path), { ...payment, target: 'advance' })); // advance carries no charge
    await assertFails(setDoc(doc(db, path), { ...payment, chargeId: null, target: 'charge' }));
  });

  it('a payment can be soft-deleted, and nothing else about it can change', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), payment);
    await assertFails(updateDoc(doc(db, path), { amount: 1 }));
    await assertFails(updateDoc(doc(db, path), { recordedBy: 'bob' }));
    await assertSucceeds(updateDoc(doc(db, path), { deleted: true }));
  });

  it('is never hard-deleted', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await setDoc(doc(db, path), payment);
    await assertFails(deleteDoc(doc(db, path)));
  });

  it("a landlord cannot write or read another portfolio's payments; signed-out reads nothing", async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pB/payments/pay1'), payment));
    await assertFails(getDocs(collection(db, 'portfolios/pB/payments')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)));
  });
});


describe('leases (ticket 14)', () => {
  beforeEach(seed);
  const path = 'portfolios/pA/leases/l1';
  const lease = { tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], endDate: null, deleted: false };
  const seedLease = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), lease));

  it('a member appends a rent period', async () => {
    await seedLease();
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(updateDoc(doc(db, path), { rentPeriods: arrayUnion({ effectiveFrom: '2026-04', amount: 35000 }) }));
  });

  it('refuses editing, replacing or dropping an existing period', async () => {
    await seedLease();
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(updateDoc(doc(db, path), { rentPeriods: [{ effectiveFrom: '2026-01', amount: 99999 }] }));
    await assertFails(updateDoc(doc(db, path), { rentPeriods: [{ effectiveFrom: '2026-04', amount: 35000 }, { effectiveFrom: '2026-01', amount: 30000 }] }));
    await assertFails(updateDoc(doc(db, path), { rentPeriods: [] }));
  });

  it('still allows renewal and soft-delete, which leave the periods alone', async () => {
    await seedLease();
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(updateDoc(doc(db, path), { endDate: '2026-12-31' }));
    await assertSucceeds(updateDoc(doc(db, path), { deleted: true }));
  });

  it('a member sets, changes and clears the Expected Pay Day override, inside the rent window only', async () => {
    await seedLease();
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(updateDoc(doc(db, path), { expectedPayDayOverride: 10 }));
    await assertSucceeds(updateDoc(doc(db, path), { expectedPayDayOverride: 15 }));
    await assertSucceeds(updateDoc(doc(db, path), { expectedPayDayOverride: null }));
    await assertFails(updateDoc(doc(db, path), { expectedPayDayOverride: 16 }));
    await assertFails(updateDoc(doc(db, path), { expectedPayDayOverride: 0 }));
    await assertFails(updateDoc(doc(db, path), { expectedPayDayOverride: '5' }));
  });

  it('advance refundability (ticket 12): a boolean flag only, on create and update', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/leases/l2'), { ...lease, advanceAgreed: 60000, advanceNonRefundable: true }));
    await assertFails(setDoc(doc(db, 'portfolios/pA/leases/l3'), { ...lease, advanceAgreed: 60000, advanceNonRefundable: 'yes' }));
    await seedLease();
    await assertSucceeds(updateDoc(doc(db, path), { advanceNonRefundable: true }));
    await assertSucceeds(updateDoc(doc(db, path), { advanceNonRefundable: false }));
    await assertFails(updateDoc(doc(db, path), { advanceNonRefundable: 1 }));
  });

  it('refuses hard delete and access from another portfolio', async () => {
    await seedLease();
    await assertFails(deleteDoc(doc(env.authenticatedContext('alice').firestore(), path)));
    await assertFails(updateDoc(doc(env.authenticatedContext('bob').firestore(), path), { endDate: '2026-12-31' }));
  });
});

describe('activity (ticket 18)', () => {
  beforeEach(async () => {
    await seed();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'portfolios/pA'), { ...portfolioFor('alice'), memberUids: ['alice', 'carol'], members: { alice: { joinedAt: 1 }, carol: { joinedAt: 1 } } });
      await setDoc(doc(ctx.firestore(), 'portfolios/pA/activity/e1'), { type: 'paymentDeleted', by: 'alice', at: 1 });
    });
  });
  const event = { type: 'recordRestored', by: 'alice', at: serverTimestamp(), kind: 'payment', recordId: 'pay1' };

  it('every member reads the whole feed, including other landlords\' entries', async () => {
    const db = env.authenticatedContext('carol').firestore();
    await assertSucceeds(getDocs(collection(db, 'portfolios/pA/activity')));
    await assertSucceeds(getDoc(doc(db, 'portfolios/pA/activity/e1')));
  });

  it('a member appends an entry in their own name with server time', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/activity/e2'), event));
  });

  it('refuses an entry in someone else\'s name, with a made-up time, or missing fields', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pA/activity/e2'), { ...event, by: 'carol' }));
    await assertFails(setDoc(doc(db, 'portfolios/pA/activity/e2'), { ...event, at: 1 }));
    await assertFails(setDoc(doc(db, 'portfolios/pA/activity/e2'), { type: 'x', by: 'alice' }));
  });

  it('entries are never edited or removed, by anyone', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(updateDoc(doc(db, 'portfolios/pA/activity/e1'), { by: 'carol' }));
    await assertFails(deleteDoc(doc(db, 'portfolios/pA/activity/e1')));
  });

  it('outsiders neither read nor write', async () => {
    const bob = env.authenticatedContext('bob').firestore();
    await assertFails(getDocs(collection(bob, 'portfolios/pA/activity')));
    await assertFails(setDoc(doc(bob, 'portfolios/pA/activity/e3'), { ...event, by: 'bob' }));
  });

  it('a deleted payment, charge or lease can be restored by any member, and still is never hard-deleted', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'portfolios/pA/payments/pay1'), { leaseId: 'l1', target: 'advance', amount: 100, method: 'cash', dateReceived: '2026-01-05', note: '', recordedBy: 'alice', recordedAt: 1, deleted: true });
      await setDoc(doc(db, 'portfolios/pA/charges/l1_2026-01'), { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 100, deleted: true });
      await setDoc(doc(db, 'portfolios/pA/leases/l1'), { tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', rentPeriods: [{ effectiveFrom: '2026-01', amount: 100 }], deleted: true });
    });
    const db = env.authenticatedContext('carol').firestore();
    await assertSucceeds(updateDoc(doc(db, 'portfolios/pA/payments/pay1'), { deleted: false }));
    await assertSucceeds(updateDoc(doc(db, 'portfolios/pA/charges/l1_2026-01'), { deleted: false }));
    await assertSucceeds(updateDoc(doc(db, 'portfolios/pA/leases/l1'), { deleted: false }));
    await assertFails(deleteDoc(doc(db, 'portfolios/pA/payments/pay1')));
  });
});

describe('ending a lease (ticket 15)', () => {
  beforeEach(seed);
  const leasePath = 'portfolios/pA/leases/l1';
  const lease = { tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], endDate: null, deleted: false };
  const seedAll = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, leasePath), lease);
      await setDoc(doc(db, 'portfolios/pA/charges/l1_2026-01'), { leaseId: 'l1', month: '2026-01', kind: 'rent', proposedAmount: 30000, deleted: false });
      await setDoc(doc(db, 'portfolios/pA/charges/l1_2026-02'), { leaseId: 'l1', month: '2026-02', kind: 'rent', proposedAmount: 30000, amountOverride: 28000, deleted: false });
    });

  it('a member ends a lease with a calendar date, as one batch with the final-month proposal and a withdrawn charge', async () => {
    await seedAll();
    const db = env.authenticatedContext('alice').firestore();
    const batch = writeBatch(db);
    batch.update(doc(db, leasePath), { endDate: '2026-01-14' });
    batch.update(doc(db, 'portfolios/pA/charges/l1_2026-01'), { proposedAmount: 14516 });
    batch.update(doc(db, 'portfolios/pA/charges/l1_2026-02'), { deleted: true });
    batch.set(doc(collection(db, 'portfolios/pA/activity')), { type: 'leaseEnded', by: 'alice', at: serverTimestamp(), leaseId: 'l1', endDate: '2026-01-14' });
    await assertSucceeds(batch.commit());
  });

  it('refuses an end date that is not a calendar date', async () => {
    await seedAll();
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(updateDoc(doc(db, leasePath), { endDate: 'tomorrow' }));
    await assertFails(updateDoc(doc(db, leasePath), { endDate: 20260114 }));
    await assertSucceeds(updateDoc(doc(db, leasePath), { endDate: null }));
  });

  it('an ended lease still accepts payments, so arrears paid later are captured', async () => {
    await seedAll();
    const db = env.authenticatedContext('alice').firestore();
    await updateDoc(doc(db, leasePath), { endDate: '2026-01-31' });
    await assertSucceeds(setDoc(doc(db, 'portfolios/pA/payments/late1'), {
      leaseId: 'l1', target: 'charge', chargeId: 'l1_2026-01', amount: 10000, method: 'cash', dateReceived: '2026-04-02', note: '', recordedBy: 'alice', recordedAt: serverTimestamp(), deleted: false,
    }));
  });

  it('the ended lease and its tenancy are still never hard-deleted', async () => {
    await seedAll();
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(deleteDoc(doc(db, leasePath)));
    await assertFails(deleteDoc(doc(db, 'portfolios/pA/charges/l1_2026-01')));
  });
});

describe('settlements (ticket 16)', () => {
  beforeEach(async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'portfolios/pA/leases/l1'), { tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], endDate: '2026-03-31', deleted: false }));
  });
  const path = 'portfolios/pA/settlements/l1';
  const record = () => ({
    leaseId: 'l1', settledOn: '2026-04-10', settledBy: 'alice', settledAt: serverTimestamp(),
    advanceHeld: 5000, arrears: 2000, deductions: [{ description: 'Broken door', amount: 1500 }], deductionChargeIds: ['l1_repair-x'], deductionsTotal: 1500,
    owed: 3500, appliedFromAdvance: 3500, net: 1500, refund: 1500, forfeited: 0, tenantOwes: 0, nonRefundable: false,
  });

  it('a member makes the settlement as one batch with its deduction charge and advance adjustments', async () => {
    const db = env.authenticatedContext('alice').firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, 'portfolios/pA/charges/l1_repair-x'), { leaseId: 'l1', month: '2026-04', kind: 'repair', amount: 1500, note: 'Broken door', deleted: false });
    batch.set(doc(db, 'portfolios/pA/payments/adj1'), {
      leaseId: 'l1', target: 'charge', source: 'advance', chargeId: 'l1_repair-x', amount: 1500, dateReceived: '2026-04-10', note: 'Settlement', recordedBy: 'alice', recordedAt: serverTimestamp(), deleted: false,
    });
    batch.set(doc(db, path), record());
    await assertSucceeds(batch.commit());
  });

  it('is frozen: it cannot be edited, replaced or deleted afterwards', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, path), record()));
    await assertFails(updateDoc(doc(db, path), { refund: 9999 }));
    await assertFails(setDoc(doc(db, path), { ...record(), refund: 0 }));
    await assertFails(deleteDoc(doc(db, path)));
  });

  it('is keyed by its lease and recorded in the signer\'s own name with the server time', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'portfolios/pA/settlements/other'), record()));
    await assertFails(setDoc(doc(db, path), { ...record(), settledBy: 'bob' }));
    await assertFails(setDoc(doc(db, path), { ...record(), settledAt: 1 }));
  });

  it('refuses malformed figures, unknown fields and deductions without an amount', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, path), { ...record(), refund: 1.5 }));
    await assertFails(setDoc(doc(db, path), { ...record(), extra: true }));
    await assertFails(setDoc(doc(db, path), { ...record(), deductions: 'none' }));
    const { deductions: _removed, ...rest } = record(); void _removed;
    await assertFails(setDoc(doc(db, path), rest));
  });

  it("members read it; another landlord cannot read or write it; signed-out reads nothing", async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(alice, path), record()));
    await assertSucceeds(getDoc(doc(alice, path)));
    const bob = env.authenticatedContext('bob').firestore();
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(setDoc(doc(bob, 'portfolios/pA/settlements/l2'), { ...record(), leaseId: 'l2', settledBy: 'bob' }));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)));
  });
});
