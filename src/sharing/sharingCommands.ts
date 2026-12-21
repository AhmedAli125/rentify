// Sharing commands: invite, accept, revoke, leave, remove, transfer. Screens never call
// Firestore (ADR-0004); security rules are the enforcement layer, the checks here only
// give a clear error before a write the rules would refuse anyway.
import {
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';

import { col, logActivity, type CommandContext } from '../commands/shared';

export type SharingErrorCode = 'not-signed-up' | 'creator-cannot-leave' | 'portfolio-not-found';

export class SharingError extends Error {
  constructor(readonly code: SharingErrorCode) {
    super(code);
  }
}

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** Publishes email -> uid so others can invite this landlord (they have "signed up"). */
export async function publishDirectoryEntry(uid: string, email: string): Promise<void> {
  await setDoc(doc(collection(getFirestore(), 'userEmails'), normaliseEmail(email)), { uid });
}

export async function inviteLandlord(ctx: CommandContext, email: string): Promise<void> {
  const db = getFirestore();
  const normalised = normaliseEmail(email);
  const entry = await getDoc(doc(collection(db, 'userEmails'), normalised));
  if (!entry.exists()) throw new SharingError('not-signed-up');
  const inviteeUid: string = entry.data()!.uid;
  const batch = writeBatch(db);
  batch.set(doc(col(ctx, 'invites'), inviteeUid), {
    inviteeUid,
    email: normalised,
    invitedBy: ctx.uid,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  logActivity(batch, ctx, { type: 'landlordInvited', inviteeUid });
  await batch.commit();
}

export type Membership = {
  createdBy: string;
  memberUids: string[];
  /** Invites sent from this portfolio and not yet answered. */
  invites: Array<{ inviteeUid: string; email: string }>;
};

/** Who is in the portfolio and who has been invited: what the Landlords screen shows. */
export async function loadMembership(ctx: CommandContext): Promise<Membership> {
  const db = getFirestore();
  const snap = await getDoc(doc(collection(db, 'portfolios'), ctx.portfolioId));
  if (!snap.exists()) throw new SharingError('portfolio-not-found');
  const invites = await getDocs(col(ctx, 'invites'));
  return {
    createdBy: snap.data()!.createdBy,
    memberUids: snap.data()!.memberUids,
    invites: invites.docs.map((d) => ({ inviteeUid: d.data().inviteeUid, email: d.data().email })),
  };
}

export type PendingInvite = { portfolioId: string; invitedBy: string; email: string };

export async function listMyInvites(uid: string): Promise<PendingInvite[]> {
  const snap = await getDocs(query(collectionGroup(getFirestore(), 'invites'), where('inviteeUid', '==', uid)));
  return snap.docs.map((d) => ({
    portfolioId: d.ref.parent.parent!.id,
    invitedBy: d.data().invitedBy,
    email: d.data().email,
  }));
}

/** Access begins here, never earlier. One batch: join the portfolio, consume the invite, log it. */
export async function acceptInvite(ctx: CommandContext): Promise<void> {
  const db = getFirestore();
  const batch = writeBatch(db);
  batch.update(doc(collection(db, 'portfolios'), ctx.portfolioId), {
    memberUids: arrayUnion(ctx.uid),
    [`members.${ctx.uid}`]: { joinedAt: serverTimestamp() },
  });
  batch.delete(doc(col(ctx, 'invites'), ctx.uid));
  logActivity(batch, ctx, { type: 'inviteAccepted' });
  await batch.commit();
}

/** The invitee turns an invite down: `ctx.uid` is the invitee. */
export async function declineInvite(ctx: CommandContext): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.delete(doc(col(ctx, 'invites'), ctx.uid));
  logActivity(batch, ctx, { type: 'inviteDeclined' });
  await batch.commit();
}

/** A landlord withdraws an invite they (or another landlord) sent. */
export async function revokeInvite(ctx: CommandContext, inviteeUid: string): Promise<void> {
  const batch = writeBatch(getFirestore());
  batch.delete(doc(col(ctx, 'invites'), inviteeUid));
  logActivity(batch, ctx, { type: 'inviteRevoked', inviteeUid });
  await batch.commit();
}

async function removeMember(ctx: CommandContext, targetUid: string, type: 'landlordRemoved' | 'landlordLeft'): Promise<void> {
  const db = getFirestore();
  const ref = doc(collection(db, 'portfolios'), ctx.portfolioId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new SharingError('portfolio-not-found');
  if (snap.data()!.createdBy === targetUid) throw new SharingError('creator-cannot-leave');
  const batch = writeBatch(db);
  batch.update(ref, { memberUids: arrayRemove(targetUid), [`members.${targetUid}`]: deleteField() });
  logActivity(batch, ctx, { type, targetUid });
  await batch.commit();
}

/** Removes one landlord. The Creator can never be removed by another, nor leave untransferred. */
export const removeLandlord = (ctx: CommandContext, targetUid: string) => removeMember(ctx, targetUid, 'landlordRemoved');

/** The signed-in landlord leaves the portfolio. */
export const leavePortfolio = (ctx: CommandContext) => removeMember(ctx, ctx.uid, 'landlordLeft');

export async function transferCreator(ctx: CommandContext, newCreatorUid: string): Promise<void> {
  const db = getFirestore();
  const batch = writeBatch(db);
  batch.update(doc(collection(db, 'portfolios'), ctx.portfolioId), { createdBy: newCreatorUid });
  logActivity(batch, ctx, { type: 'creatorTransferred', newCreatorUid });
  await batch.commit();
}
