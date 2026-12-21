// Sharing commands: invite, accept, revoke, leave, remove, transfer. Screens never call
// Firestore (ADR-0004); security rules are the enforcement layer, the checks here only
// give a clear error before a write the rules would refuse anyway.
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
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';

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

export async function inviteLandlord(portfolioId: string, inviterUid: string, email: string): Promise<void> {
  const db = getFirestore();
  const normalised = normaliseEmail(email);
  const entry = await getDoc(doc(collection(db, 'userEmails'), normalised));
  if (!entry.exists()) throw new SharingError('not-signed-up');
  const inviteeUid: string = entry.data()!.uid;
  await setDoc(doc(collection(db, `portfolios/${portfolioId}/invites`), inviteeUid), {
    inviteeUid,
    email: normalised,
    invitedBy: inviterUid,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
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

/** Access begins here, never earlier. One batch: join the portfolio and consume the invite. */
export async function acceptInvite(portfolioId: string, uid: string): Promise<void> {
  const db = getFirestore();
  const batch = writeBatch(db);
  batch.update(doc(collection(db, 'portfolios'), portfolioId), {
    memberUids: arrayUnion(uid),
    [`members.${uid}`]: { joinedAt: serverTimestamp() },
  });
  batch.delete(doc(collection(db, `portfolios/${portfolioId}/invites`), uid));
  await batch.commit();
}

export async function declineInvite(portfolioId: string, uid: string): Promise<void> {
  await revokeInvite(portfolioId, uid);
}

export async function revokeInvite(portfolioId: string, inviteeUid: string): Promise<void> {
  await deleteDoc(doc(collection(getFirestore(), `portfolios/${portfolioId}/invites`), inviteeUid));
}

/** Removes one landlord. The Creator can never be removed by another, nor leave untransferred. */
export async function removeLandlord(portfolioId: string, targetUid: string): Promise<void> {
  const ref = doc(collection(getFirestore(), 'portfolios'), portfolioId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new SharingError('portfolio-not-found');
  if (snap.data()!.createdBy === targetUid) throw new SharingError('creator-cannot-leave');
  await updateDoc(ref, { memberUids: arrayRemove(targetUid), [`members.${targetUid}`]: deleteField() });
}

export const leavePortfolio = removeLandlord;

export async function transferCreator(portfolioId: string, newCreatorUid: string): Promise<void> {
  await updateDoc(doc(collection(getFirestore(), 'portfolios'), portfolioId), { createdBy: newCreatorUid });
}
