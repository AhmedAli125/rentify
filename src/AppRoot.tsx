import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { SignInScreen } from './auth/SignInScreen';
import { signOut } from './auth/authCommands';
import { strings } from './auth/strings';
import { useSession } from './auth/useSession';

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
      // Placeholder landing: ticket 04 replaces this with the rentals list.
      return (
        <View style={styles.center}>
          <Text>{strings.landed}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={strings.signOut} onPress={() => signOut()} style={styles.button}>
            <Text style={styles.buttonText}>{strings.signOut}</Text>
          </Pressable>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  buttonText: { color: '#F4F0E5' },
});
