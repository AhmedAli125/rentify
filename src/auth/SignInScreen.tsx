import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AuthError, type AuthErrorCode, register, signIn } from './authCommands';
import { strings } from './strings';

export function SignInScreen() {
  const [mode, setMode] = useState<'signIn' | 'register'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    if (!email.includes('@')) return setError('invalid-email');
    setBusy(true);
    setError(null);
    try {
      await (mode === 'signIn' ? signIn : register)(email, password);
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
      setBusy(false);
    }
    // On success the session hook swaps this screen out; nothing more to do here.
  }

  const label = mode === 'signIn' ? strings.signIn : strings.register;
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{strings.appName}</Text>
      <TextInput
        accessibilityLabel={strings.emailLabel}
        placeholder={strings.emailLabel}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <TextInput
        accessibilityLabel={strings.passwordLabel}
        placeholder={strings.passwordLabel}
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      {error && <Text style={styles.error}>{strings.errors[error]}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={submit} style={styles.button}>
        <Text style={styles.buttonText}>{busy ? strings.working : label}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => { setMode(mode === 'signIn' ? 'register' : 'signIn'); setError(null); }}>
        <Text style={styles.link}>{mode === 'signIn' ? strings.switchToRegister : strings.switchToSignIn}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  title: { fontSize: 28, fontWeight: '600', textAlign: 'center', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
