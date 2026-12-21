// The activity feed store: one subscription to the portfolio's activity, newest first. Like the
// portfolio store, screens read it from here and never query Firestore. Works from the local cache.
import { collection, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { orderFeed, toActivityEvent, type ActivityEvent } from '../domain/activity';

export type ActivityState = { status: 'loading' | 'ready' | 'offline'; events: ActivityEvent[] };

export function useActivity(portfolioId: string): ActivityState {
  const [state, setState] = useState<ActivityState>({ status: 'loading', events: [] });
  useEffect(() => {
    setState({ status: 'loading', events: [] });
    return onSnapshot(
      collection(getFirestore(), `portfolios/${portfolioId}/activity`),
      { includeMetadataChanges: true },
      (snap) =>
        setState({
          status: snap.metadata.fromCache ? 'offline' : 'ready',
          events: orderFeed(snap.docs.map((d) => toActivityEvent({ id: d.id, ...d.data() }))),
        }),
      () => undefined, // permission or network errors leave the last known feed in place
    );
  }, [portfolioId]);
  return state;
}
