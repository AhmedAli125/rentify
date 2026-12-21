import { getAuth, onAuthStateChanged } from '@react-native-firebase/auth';
import { useEffect, useState } from 'react';

import { ensurePortfolio } from './authCommands';

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'error' }
  | { status: 'ready'; uid: string; portfolioId: string };

/** The signed-in landlord and the portfolio they land in. Persists across relaunch (native). */
export function useSession(attempt = 0): Session {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(getAuth(), (user) => {
      if (!user) {
        setSession({ status: 'signedOut' });
        return;
      }
      setSession({ status: 'loading' });
      ensurePortfolio(user.uid).then(
        (portfolioId) => !cancelled && setSession({ status: 'ready', uid: user.uid, portfolioId }),
        () => !cancelled && setSession({ status: 'error' }),
      );
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [attempt]);

  return session;
}
