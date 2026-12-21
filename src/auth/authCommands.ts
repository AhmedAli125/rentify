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
  waitForPendingWrites,
  where,
} from '@react-native-firebase/firestore';
import { publishDirectoryEntry } from '../sharing/sharingCommands';

export type AuthErrorCode = 'invalid-credentials' | 'email-in-use' | 'weak-password' | 'invalid-email' | 'network' | 'unsynced-writes' | 'unknown';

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

type Membership = { id: string; data: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Which portfolio opens when a landlord belongs to several (membership is many-to-many; v1 has no
 * switcher). Deterministic, so every launch and every device agrees:
 *  1. a portfolio with more than one landlord beats one they have to themselves: an invitee's own
 *     auto-created `p_<uid>` stays empty and hidden, and a second landlord sees the shared records at once;
 *  2. among those, one they were invited into beats one they created (accepting is the deliberate act);
 *  3. then the one they joined most recently, then the lowest id.
 * If they leave the shared portfolio, their own is what remains.
 */
function choosePortfolio(uid: string, memberships: Membership[]): string {
  const joinedMs = (m: Membership): number => m.data.members?.[uid]?.joinedAt?.toMillis?.() ?? 0;
  const rank = (m: Membership) => [m.data.memberUids.length > 1 ? 0 : 1, m.data.createdBy === uid ? 1 : 0, -joinedMs(m)];
  return [...memberships].sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return a.id < b.id ? -1 : 1;
  })[0].id;
}

/**
 * Returns the id of the landlord's portfolio, creating one on first sign-in. When they belong to more
 * than one, `choosePortfolio` decides. The new portfolio's id is derived from the uid so a retried or
 * raced first sign-in rewrites the same document instead of creating a second portfolio.
 */
export async function ensurePortfolio(uid: string): Promise<string> {
  const db = getFirestore();
  const existing = await getDocs(query(collection(db, 'portfolios'), where('memberUids', 'array-contains', uid)));
  if (!existing.empty) return choosePortfolio(uid, existing.docs.map((d) => ({ id: d.id, data: d.data() })));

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

const SYNC_WAIT_MS = 4000;

/**
 * Signs out and wipes the on-device Firestore cache so the next landlord never sees this one's data.
 * The cache also holds writes that have not reached the server yet (SPEC story 57: an offline entry
 * must never be lost), and wiping it would discard them. So it first waits for the server to
 * acknowledge every pending write; if that does not happen in time, it refuses with
 * `unsynced-writes` and changes nothing. The landlord signs out once back online.
 */
export async function signOut({ waitMs = SYNC_WAIT_MS }: { waitMs?: number } = {}): Promise<void> {
  const db = getFirestore();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const synced = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), waitMs); }),
  ]);
  clearTimeout(timer);
  if (!synced) throw new AuthError('unsynced-writes');
  await terminate(db);
  await clearPersistence(db);
  await firebaseSignOut(getAuth());
}
