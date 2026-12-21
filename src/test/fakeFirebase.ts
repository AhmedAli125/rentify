/* eslint-disable @typescript-eslint/no-explicit-any -- test double for native modules */
// In-memory stand-in for the React Native Firebase native modules (the system boundary).
// Only what auth tests need. Used via jest.mock factories in each test file.
export type FakeUser = { uid: string; email: string };

export function createFakeFirebase() {
  const docs = new Map<string, Record<string, any>>();
  const accounts = new Map<string, { uid: string; password: string }>();
  let currentUser: FakeUser | null = null;
  let listeners: Array<(u: FakeUser | null) => void> = [];
  let terminated = false;
  let pendingWrites = false;
  const calls: string[] = [];
  let autoId = 0;
  let snapshotListeners: Array<{ prefix: string; cb: (s: any) => void }> = [];

  const notify = () => listeners.forEach((l) => l(currentUser));

  const auth = {
    getAuth: () => ({ get currentUser() { return currentUser; } }),
    onAuthStateChanged: (_a: unknown, cb: (u: FakeUser | null) => void) => {
      listeners.push(cb);
      queueMicrotask(() => cb(currentUser)); // native restores a persisted session asynchronously
      return () => { listeners = listeners.filter((l) => l !== cb); };
    },
    createUserWithEmailAndPassword: async (_a: unknown, email: string, password: string) => {
      if (accounts.has(email)) throw Object.assign(new Error('exists'), { code: 'auth/email-already-in-use' });
      const uid = `uid-${accounts.size + 1}`;
      accounts.set(email, { uid, password });
      currentUser = { uid, email };
      notify();
      return { user: currentUser };
    },
    signInWithEmailAndPassword: async (_a: unknown, email: string, password: string) => {
      const acct = accounts.get(email);
      if (!acct || acct.password !== password) throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
      currentUser = { uid: acct.uid, email };
      notify();
      return { user: currentUser };
    },
    signOut: async () => { calls.push('signOut'); currentUser = null; notify(); },
  };

  const applyUpdate = (path: string, patch: Record<string, any>) => {
    const cur = docs.get(path);
    if (!cur) throw Object.assign(new Error('not-found'), { code: 'firestore/not-found' });
    const next: Record<string, any> = { ...cur };
    for (const [key, val] of Object.entries(patch)) {
      const [top, sub] = key.split('.');
      if (sub !== undefined) {
        const map = { ...(next[top] ?? {}) };
        if (val?.__op === 'delete') delete map[sub]; else map[sub] = val;
        next[top] = map;
      } else if (val?.__op === 'union') {
        next[top] = [...(next[top] ?? []), ...val.v.filter((x: unknown) => !(next[top] ?? []).includes(x))];
      } else if (val?.__op === 'remove') {
        next[top] = (next[top] ?? []).filter((x: unknown) => !val.v.includes(x));
      } else next[top] = val;
    }
    docs.set(path, next);
  };
  let offline = true;
  const snapshotOf = (path: string) => ({
    metadata: { fromCache: offline },
    docs: [...docs.entries()]
      .filter(([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'))
      .map(([p, d]) => ({ id: p.split('/').pop()!, data: () => d })),
  });
  const emitChanges = () => snapshotListeners.forEach((l) => l.cb(snapshotOf(l.prefix)));

  // set with {merge: true} keeps fields the write does not mention, as Firestore does.
  const writeDoc = (path: string, data: Record<string, any>, opts?: { merge?: boolean }) =>
    docs.set(path, opts?.merge ? { ...(docs.get(path) ?? {}), ...data } : data);

  const matchesWhere = (data: any, w: any) => w.op === 'array-contains' && (data[w.field] ?? []).includes(w.value);
  const firestore = {
    getFirestore: () => ({}),
    collection: (_db: unknown, path: string) => ({ path }),
    doc: (a: any, p1?: string) => {
      const id = p1 ?? `auto${++autoId}`;
      return { path: `${a.path}/${id}`, id };
    },
    where: (field: string, op: string, value: unknown) => ({ field, op, value }),
    query: (col: { path?: string; group?: string }, ...wheres: any[]) => ({ ...col, wheres }),
    getDocs: async (q: { path?: string; group?: string; wheres?: any[] }) => {
      if (q.group) {
        const hits = [...docs.entries()]
          .filter(([p]) => p.split('/').slice(-2)[0] === q.group)
          .filter(([, d]) => (q.wheres ?? []).every((w) => w.op === '==' ? d[w.field] === w.value : matchesWhere(d, w)))
          .map(([p, d]) => ({ id: p.split('/').pop()!, ref: { path: p, parent: { parent: { id: p.split('/')[1] } } }, data: () => d }));
        return { empty: hits.length === 0, docs: hits };
      }
      const base = q.path ?? '';
      const docsOut = [...docs.entries()]
        .filter(([p]) => p.startsWith(`${base}/`) && !p.slice(base.length + 1).includes('/'))
        .filter(([, d]) => (q.wheres ?? []).every((w) => matchesWhere(d, w)))
        .map(([p, d]) => ({ id: p.split('/').pop()!, data: () => d }));
      return { empty: docsOut.length === 0, docs: docsOut };
    },
    setDoc: async (ref: { path: string }, data: Record<string, any>, opts?: { merge?: boolean }) => { writeDoc(ref.path, data, opts); emitChanges(); },
    getDoc: async (ref: { path: string }) => ({ exists: () => docs.has(ref.path), data: () => docs.get(ref.path) }),
    deleteDoc: async (ref: { path: string }) => { docs.delete(ref.path); emitChanges(); },
    updateDoc: async (ref: { path: string }, patch: Record<string, any>) => { applyUpdate(ref.path, patch); emitChanges(); },
    writeBatch: () => {
      const ops: Array<() => void> = [];
      const batch = {
        set: (ref: { path: string }, data: Record<string, any>, opts?: { merge?: boolean }) => { ops.push(() => writeDoc(ref.path, data, opts)); return batch; },
        update: (ref: { path: string }, patch: Record<string, any>) => { ops.push(() => applyUpdate(ref.path, patch)); return batch; },
        delete: (ref: { path: string }) => { ops.push(() => { docs.delete(ref.path); }); return batch; },
        commit: async () => { calls.push('commit'); ops.forEach((o) => o()); emitChanges(); },
      };
      return batch;
    },
    collectionGroup: (_db: unknown, id: string) => ({ group: id }),
    arrayUnion: (...v: unknown[]) => ({ __op: 'union', v }),
    arrayRemove: (...v: unknown[]) => ({ __op: 'remove', v }),
    deleteField: () => ({ __op: 'delete' }),
    // Fires immediately from "cache", then again on every write; fromCache stays true while `offline`.
    onSnapshot: (col: { path: string }, ...rest: any[]) => {
      const cb = rest.find((r) => typeof r === 'function') as (s: any) => void;
      const entry = { prefix: col.path, cb };
      snapshotListeners.push(entry);
      queueMicrotask(() => snapshotListeners.includes(entry) && cb(snapshotOf(col.path)));
      return () => { snapshotListeners = snapshotListeners.filter((l) => l !== entry); };
    },
    serverTimestamp: () => 'SERVER_TS',
    // Resolves once the server has acknowledged every local write; offline with writes queued, never.
    waitForPendingWrites: async () => { if (pendingWrites) await new Promise<void>(() => undefined); },
    terminate: async () => { calls.push('terminate'); terminated = true; },
    clearPersistence: async () => {
      if (!terminated) throw new Error('must terminate first');
      calls.push('clearPersistence');
      docs.clear();
    },
  };

  return {
    auth, firestore, docs, calls,
    seedAccount: (email: string, password: string, uid: string) => accounts.set(email, { uid, password }),
    setPendingWrites: (v: boolean) => { pendingWrites = v; },
    setOffline: (v: boolean) => { offline = v; emitChanges(); },
    reset: () => { offline = true; snapshotListeners = []; autoId = 0; docs.clear(); accounts.clear(); calls.length = 0; currentUser = null; terminated = false; pendingWrites = false; listeners = []; },
    restoreSession: (u: FakeUser) => { currentUser = u; },
  };
}

// jest.mock factories run before imports; they reach the shared instance through here.
let shared: ReturnType<typeof createFakeFirebase> | undefined;
export const __fake = () => (shared ??= createFakeFirebase());
