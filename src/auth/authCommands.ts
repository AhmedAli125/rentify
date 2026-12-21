// Auth and first-sign-in commands. Screens call these; screens never call Firestore (ADR-0004).
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from '@react-native-firebase/auth';
import {
  clearPersistence,
  collection,
  doc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  terminate,
  where,
} from '@react-native-firebase/firestore';
import { publishDirectoryEntry } from '../sharing/sharingCommands';

export type AuthErrorCode = 'invalid-credentials' | 'email-in-use' | 'weak-password' | 'invalid-email' | 'network' | 'unknown';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code);
  }
}

const CODE_MAP: Record<string, AuthErrorCode> = {
  'auth/invalid-credential': 'invalid-credentials',
  'auth/wrong-password': 'invalid-credentials',
  'auth/user-not-found': 'invalid-credentials',
  'auth/email-already-in-use': 'email-in-use',
  'auth/weak-password': 'weak-password',
  'auth/invalid-email': 'invalid-email',
  'auth/network-request-failed': 'network',
};

function translate(e: unknown): AuthError {
  const code = (e as { code?: string })?.code;
  return new AuthError((code && CODE_MAP[code]) || 'unknown');
}

export async function signIn(email: string, password: string): Promise<string> {
  try {
    const cred = await signInWithEmailAndPassword(getAuth(), email.trim(), password);
    await publishDirectoryEntry(cred.user.uid, email);
    return cred.user.uid;
  } catch (e) {
    throw translate(e);
  }
}

export async function register(email: string, password: string): Promise<string> {
  try {
    const cred = await createUserWithEmailAndPassword(getAuth(), email.trim(), password);
    await publishDirectoryEntry(cred.user.uid, email);
    return cred.user.uid;
  } catch (e) {
    throw translate(e);
  }
}

/**
 * Returns the id of the landlord's portfolio, creating one on first sign-in.
 * Membership is many-to-many; v1 simply opens the first portfolio found (no switcher).
 * The new portfolio's id is derived from the uid so a retried or raced first sign-in
 * rewrites the same document instead of creating a second portfolio.
 */
export async function ensurePortfolio(uid: string): Promise<string> {
  const db = getFirestore();
  const existing = await getDocs(query(collection(db, 'portfolios'), where('memberUids', 'array-contains', uid)));
  if (!existing.empty) return existing.docs[0].id;

  const id = `p_${uid}`;
  await setDoc(doc(collection(db, 'portfolios'), id), {
    name: '',
    createdBy: uid,
    memberUids: [uid],
    members: { [uid]: { joinedAt: serverTimestamp() } },
    createdAt: serverTimestamp(),
  });
  return id;
}

/** Wipes the on-device Firestore cache so the next landlord never sees this one's data. */
export async function signOut(): Promise<void> {
  const db = getFirestore();
  await terminate(db);
  await clearPersistence(db);
  await firebaseSignOut(getAuth());
}
