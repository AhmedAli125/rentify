// THROWAWAY (ticket 01): proves the device talks to live Firestore.
// This is the ONLY place a screen may call Firestore directly. Real screens go through
// commands (ADR-0004). Delete this when ticket 03 lands a real first screen.
import { doc, getDoc, getFirestore, serverTimestamp, setDoc } from '@react-native-firebase/firestore';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';

const CHECK_DOC_PATH = '_setup/connection-check';

type Status = { kind: 'idle' } | { kind: 'working' } | { kind: 'ok'; value: string } | { kind: 'error'; message: string };

export function ConnectionCheckScreen() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function run() {
    setStatus({ kind: 'working' });
    try {
      const ref = doc(getFirestore(), CHECK_DOC_PATH);
      const nonce = Math.random().toString(36).slice(2);
      await setDoc(ref, { nonce, writtenAt: serverTimestamp() });
      const snapshot = await getDoc(ref);
      const value = String(snapshot.data()?.nonce);
      setStatus({ kind: 'ok', value });
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('app.title')}</Text>
      <Pressable accessibilityRole="button" onPress={run} style={styles.button}>
        <Text style={styles.buttonText}>{status.kind === 'working' ? t('connection.working') : t('connection.check')}</Text>
      </Pressable>
      {status.kind === 'ok' && <Text>{t('connection.readBack', { value: status.value })}</Text>}
      {status.kind === 'error' && <Text>{t('connection.failed', { message: status.message })}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 28, fontWeight: '600' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8 },
  buttonText: { color: '#F4F0E5' },
});
