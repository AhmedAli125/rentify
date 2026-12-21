import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { SignInScreen } from './auth/SignInScreen';
import { signOut } from './auth/authCommands';
import { strings } from './auth/strings';
import { useSession } from './auth/useSession';
import { PortfolioProvider } from './portfolio/usePortfolio';
import { systemClock } from './platform/clock';
import { AddRentalScreen } from './rentals/AddRentalScreen';
import { RentalsListScreen } from './rentals/RentalsListScreen';

const clock = systemClock();

function Rentals({ uid, portfolioId }: { uid: string; portfolioId: string }) {
  const [adding, setAdding] = useState(false);
  const today = clock.today();
  return (
    <PortfolioProvider portfolioId={portfolioId} clock={clock}>
      {adding ? (
        <AddRentalScreen ctx={{ portfolioId, uid }} today={today} onDone={() => setAdding(false)} />
      ) : (
        <RentalsListScreen today={today} onAdd={() => setAdding(true)} onSignOut={() => signOut()} />
      )}
    </PortfolioProvider>
  );
}

export function AppRoot() {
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
      return <Rentals uid={session.uid} portfolioId={session.portfolioId} />;
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  buttonText: { color: '#F4F0E5' },
});
