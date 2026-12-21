import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActivityScreen } from './activity/ActivityScreen';
import { activityStrings } from './activity/strings';
import { setAdvanceNonRefundable } from './commands/advanceCommands';
import { SignInScreen } from './auth/SignInScreen';
import { signOut } from './auth/authCommands';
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

const defaultClock = systemClock();

/** The app opens on the home screen; the full rentals list is one tap away. */
type InitialView = 'home' | 'rentals';

function Rentals({ uid, portfolioId, clock, initialView }: { uid: string; portfolioId: string; clock: Clock; initialView: InitialView }) {
  const [listing, setListing] = useState(initialView === 'rentals');
  const [adding, setAdding] = useState(false);
  const [payingLease, setPayingLease] = useState<string | null>(null);
  const [statementLease, setStatementLease] = useState<string | null>(null);
  const [adjustingLease, setAdjustingLease] = useState<string | null>(null);
  const [endingLease, setEndingLease] = useState<string | null>(null);
  const [settlingLease, setSettlingLease] = useState<string | null>(null);
  const [viewingActivity, setViewingActivity] = useState(false);
  const today = clock.today();
  return (
    <PortfolioProvider portfolioId={portfolioId} clock={clock}>
      {viewingActivity ? (
        <ActivityScreen ctx={{ portfolioId, uid }} onBack={() => setViewingActivity(false)} />
      ) : settlingLease ? (
        <SettlementScreen ctx={{ portfolioId, uid }} leaseId={settlingLease} today={today} onDone={() => setSettlingLease(null)} />
      ) : endingLease ? (
        <EndLeaseScreen ctx={{ portfolioId, uid }} leaseId={endingLease} today={today} onDone={() => setEndingLease(null)} />
      ) : adjustingLease ? (
        <AdjustFromAdvanceScreen ctx={{ portfolioId, uid }} leaseId={adjustingLease} today={today} onDone={() => setAdjustingLease(null)} />
      ) : statementLease ? (
        <LeaseStatementScreen ctx={{ portfolioId, uid }} leaseId={statementLease} today={today} onAdjustFromAdvance={setAdjustingLease} onBack={() => setStatementLease(null)} />
      ) : payingLease ? (
        <RecordPaymentScreen ctx={{ portfolioId, uid }} leaseId={payingLease} today={today} onDone={() => setPayingLease(null)} />
      ) : adding ? (
        <AddRentalScreen ctx={{ portfolioId, uid }} today={today} onDone={() => setAdding(false)} />
      ) : !listing ? (
        <HomeScreen today={today} onAdd={() => setAdding(true)} onSignOut={() => signOut()} onRecordPayment={setPayingLease} onOpenRentals={() => setListing(true)} onOpenActivity={() => setViewingActivity(true)} />
      ) : (
        <>
          <RentalsListScreen today={today} onAdd={() => setAdding(true)} onSignOut={() => signOut()} onRecordPayment={setPayingLease} onOpenStatement={setStatementLease} onEndLease={setEndingLease} onSettle={setSettlingLease} onAdjustFromAdvance={setAdjustingLease} onSetNonRefundable={(leaseId, flag) => void setAdvanceNonRefundable({ portfolioId, uid }, leaseId, flag)} />
          <Pressable accessibilityRole="button" accessibilityLabel={homeStrings.back} onPress={() => setListing(false)} style={styles.activity}>
            <Text style={styles.activityText}>{homeStrings.back}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={activityStrings.open} onPress={() => setViewingActivity(true)} style={styles.activity}>
            <Text style={styles.activityText}>{activityStrings.open}</Text>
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
      return <Rentals uid={session.uid} portfolioId={session.portfolioId} clock={clock} initialView={initialView} />;
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  activity: { padding: 16, alignItems: 'center' },
  activityText: { color: '#0F4C45' },
  buttonText: { color: '#F4F0E5' },
});
