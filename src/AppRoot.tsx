import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActivityScreen } from './activity/ActivityScreen';
import { activityStrings } from './activity/strings';
import { setAdvanceNonRefundable } from './commands/advanceCommands';
import { SignInScreen } from './auth/SignInScreen';
import { AuthError, signOut, type AuthErrorCode } from './auth/authCommands';
import { strings } from './auth/strings';
import { useSession } from './auth/useSession';
import { AdjustFromAdvanceScreen } from './advance/AdjustFromAdvanceScreen';
import { PortfolioProvider } from './portfolio/usePortfolio';
import { RecordPaymentScreen } from './payments/RecordPaymentScreen';
import { systemClock, type Clock } from './platform/clock';
import { EndLeaseScreen } from './lease/EndLeaseScreen';
import { SettlementScreen } from './settlement/SettlementScreen';
import { LeaseStatementScreen } from './statement/LeaseStatementScreen';
import { AddRentalScreen } from './rentals/AddRentalScreen';
import { HomeScreen } from './home/HomeScreen';
import { homeStrings } from './home/strings';
import { RentalsListScreen } from './rentals/RentalsListScreen';
import { LandlordsScreen } from './sharing/LandlordsScreen';
import { landlordStrings } from './sharing/strings';

const defaultClock = systemClock();

/** The app opens on the home screen; the full rentals list is one tap away. */
type InitialView = 'home' | 'rentals';

// Where the landlord is, beyond the home screen or rentals list underneath. A stack, so closing a
// screen returns to whichever one opened it (statement -> adjust -> back to the statement).
type Screen =
  | { name: 'add' | 'activity' | 'landlords' }
  | { name: 'pay' | 'statement' | 'adjust' | 'end' | 'settle'; leaseId: string };

function Rentals({ uid, portfolioId, clock, initialView, onMembershipChanged }: { uid: string; portfolioId: string; clock: Clock; initialView: InitialView; onMembershipChanged: () => void }) {
  const [listing, setListing] = useState(initialView === 'rentals');
  const [stack, setStack] = useState<Screen[]>([]);
  const [signOutError, setSignOutError] = useState<AuthErrorCode | null>(null);
  const ctx = useMemo(() => ({ portfolioId, uid }), [portfolioId, uid]);
  const today = clock.today();

  const open = useCallback((screen: Screen) => setStack((s) => [...s, screen]), []);
  const close = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const forLease = useCallback((name: 'pay' | 'statement' | 'adjust' | 'end' | 'settle') => (leaseId: string) => open({ name, leaseId }), [open]);

  const actions = useMemo(() => ({
    onAdd: () => open({ name: 'add' }),
    onSignOut: async () => {
      setSignOutError(null);
      try {
        await signOut();
      } catch (e) {
        setSignOutError(e instanceof AuthError ? e.code : 'unknown');
      }
    },
    onRecordPayment: forLease('pay'),
    onOpenStatement: forLease('statement'),
    onAdjustFromAdvance: forLease('adjust'),
    onEndLease: forLease('end'),
    onSettle: forLease('settle'),
    onSetNonRefundable: (leaseId: string, flag: boolean) => void setAdvanceNonRefundable(ctx, leaseId, flag),
    onOpenActivity: () => open({ name: 'activity' }),
    onOpenLandlords: () => open({ name: 'landlords' }),
  }), [ctx, open, forLease]);

  const top = stack[stack.length - 1];
  const renderTop = () => {
    switch (top?.name) {
      case 'activity': return <ActivityScreen ctx={ctx} onBack={close} />;
      case 'landlords': return <LandlordsScreen ctx={ctx} onMembershipChanged={onMembershipChanged} onBack={close} />;
      case 'settle': return <SettlementScreen ctx={ctx} leaseId={top.leaseId} today={today} onDone={close} />;
      case 'end': return <EndLeaseScreen ctx={ctx} leaseId={top.leaseId} today={today} onDone={close} />;
      case 'adjust': return <AdjustFromAdvanceScreen ctx={ctx} leaseId={top.leaseId} today={today} onDone={close} />;
      case 'statement': return <LeaseStatementScreen ctx={ctx} leaseId={top.leaseId} today={today} onAdjustFromAdvance={actions.onAdjustFromAdvance} onBack={close} />;
      case 'pay': return <RecordPaymentScreen ctx={ctx} leaseId={top.leaseId} today={today} onDone={close} />;
      case 'add': return <AddRentalScreen ctx={ctx} today={today} onDone={close} />;
      default: return null;
    }
  };

  return (
    <PortfolioProvider portfolioId={portfolioId} clock={clock}>
      {signOutError && <Text accessibilityRole="alert" style={styles.alert}>{strings.error(signOutError)}</Text>}
      {top ? (
        renderTop()
      ) : !listing ? (
        <HomeScreen ctx={ctx} today={today} actions={actions} onOpenRentals={() => setListing(true)} />
      ) : (
        <>
          <RentalsListScreen today={today} actions={actions} />
          <Pressable accessibilityRole="button" accessibilityLabel={homeStrings.back} onPress={() => setListing(false)} style={styles.activity}>
            <Text style={styles.activityText}>{homeStrings.back}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={activityStrings.open} onPress={actions.onOpenActivity} style={styles.activity}>
            <Text style={styles.activityText}>{activityStrings.open}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={landlordStrings.open} onPress={actions.onOpenLandlords} style={styles.activity}>
            <Text style={styles.activityText}>{landlordStrings.open}</Text>
          </Pressable>
        </>
      )}
    </PortfolioProvider>
  );
}

export function AppRoot({ clock = defaultClock, initialView = 'home' }: { clock?: Clock; initialView?: InitialView } = {}) {
  const [attempt, setAttempt] = useState(0);
  const session = useSession(attempt);

  switch (session.status) {
    case 'loading':
      return (
        <View style={styles.center}>
          <ActivityIndicator accessibilityLabel={strings.loadingPortfolio} />
        </View>
      );
    case 'signedOut':
      return <SignInScreen />;
    case 'error':
      return (
        <View style={styles.center}>
          <Text>{strings.portfolioError}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={strings.retry} onPress={() => setAttempt(attempt + 1)} style={styles.button}>
            <Text style={styles.buttonText}>{strings.retry}</Text>
          </Pressable>
        </View>
      );
    case 'ready':
      return <Rentals key={session.portfolioId} uid={session.uid} portfolioId={session.portfolioId} clock={clock} initialView={initialView} onMembershipChanged={() => setAttempt(attempt + 1)} />;
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  alert: { color: '#B3261E', padding: 16 },
  activity: { padding: 16, alignItems: 'center' },
  activityText: { color: '#0F4C45' },
  buttonText: { color: '#F4F0E5' },
});
