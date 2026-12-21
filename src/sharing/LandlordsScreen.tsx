import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CommandContext } from '../commands/shared';
import {
  acceptInvite,
  declineInvite,
  inviteLandlord,
  leavePortfolio,
  listMyInvites,
  loadMembership,
  removeLandlord,
  revokeInvite,
  SharingError,
  transferCreator,
  type Membership,
  type PendingInvite,
} from './sharingCommands';
import { type LandlordsError, landlordStrings as s } from './strings';

/**
 * Who is in this portfolio and who has been invited, plus the invitations waiting for the signed-in
 * landlord. Everything goes through the sharing commands; access begins only when an invite is accepted.
 * `onMembershipChanged` fires after the landlord joins or leaves a portfolio, so the app reopens on the right one.
 */
export function LandlordsScreen({ ctx, onMembershipChanged, onBack }: { ctx: CommandContext; onMembershipChanged: () => void; onBack: () => void }) {
  const [membership, setMembership] = useState<Membership | null>(null);
  const [myInvites, setMyInvites] = useState<PendingInvite[]>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<LandlordsError | null>(null);

  const refresh = useCallback(async () => {
    const [m, mine] = await Promise.all([loadMembership(ctx), listMyInvites(ctx.uid)]);
    setMembership(m);
    setMyInvites(mine);
  }, [ctx]);

  useEffect(() => {
    refresh().catch(() => setError('unknown'));
  }, [refresh]);

  // Runs one command, then reloads; a refusal becomes a message rather than a crash.
  async function run(action: () => Promise<void>, afterwards: 'refresh' | 'reopen' = 'refresh') {
    setError(null);
    try {
      await action();
      if (afterwards === 'reopen') onMembershipChanged();
      else {
        setEmail('');
        await refresh();
      }
    } catch (e) {
      setError(e instanceof SharingError ? e.code : 'unknown');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {error && <Text accessibilityRole="alert" style={styles.error}>{s.error(error)}</Text>}

      <Text style={styles.heading}>{s.yourInvites}</Text>
      {myInvites.length === 0 && <Text>{s.noInvites}</Text>}
      {myInvites.map((inv) => (
        <View key={inv.portfolioId} testID="my-invite" style={styles.row}>
          <Text>{s.invite}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={s.accept} onPress={() => run(() => acceptInvite({ portfolioId: inv.portfolioId, uid: ctx.uid }), 'reopen')}>
            <Text style={styles.link}>{s.accept}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={s.decline} onPress={() => run(() => declineInvite({ portfolioId: inv.portfolioId, uid: ctx.uid }))}>
            <Text style={styles.link}>{s.decline}</Text>
          </Pressable>
        </View>
      ))}

      <Text style={styles.heading}>{s.members}</Text>
      {membership?.memberUids.map((uid) => {
        const self = uid === ctx.uid;
        const isCreator = uid === membership.createdBy;
        const iAmCreator = membership.createdBy === ctx.uid;
        return (
          <View key={uid} testID="member" style={styles.row}>
            <Text>{self ? s.you : s.other}{isCreator ? ` (${s.creator})` : ''}</Text>
            {self && !isCreator && (
              <Pressable accessibilityRole="button" accessibilityLabel={s.leave} onPress={() => run(() => leavePortfolio(ctx), 'reopen')}>
                <Text style={styles.link}>{s.leave}</Text>
              </Pressable>
            )}
            {!self && !isCreator && (
              <Pressable accessibilityRole="button" accessibilityLabel={s.remove} onPress={() => run(() => removeLandlord(ctx, uid))}>
                <Text style={styles.link}>{s.remove}</Text>
              </Pressable>
            )}
            {!self && iAmCreator && (
              <Pressable accessibilityRole="button" accessibilityLabel={s.makeCreator} onPress={() => run(() => transferCreator(ctx, uid))}>
                <Text style={styles.link}>{s.makeCreator}</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {membership && membership.invites.length > 0 && <Text style={styles.heading}>{s.sent}</Text>}
      {membership?.invites.map((inv) => (
        <View key={inv.inviteeUid} testID="sent-invite" style={styles.row}>
          <Text>{inv.email}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={s.withdraw} onPress={() => run(() => revokeInvite(ctx, inv.inviteeUid))}>
            <Text style={styles.link}>{s.withdraw}</Text>
          </Pressable>
        </View>
      ))}

      <TextInput accessibilityLabel={s.email} placeholder={s.email} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
      <Pressable accessibilityRole="button" accessibilityLabel={s.send} onPress={() => run(() => inviteLandlord(ctx, email))} style={styles.button}>
        <Text style={styles.buttonText}>{s.send}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.back} onPress={onBack}>
        <Text style={styles.link}>{s.back}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  heading: { fontWeight: '600', marginTop: 8 },
  row: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 12, gap: 2 },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', paddingVertical: 8 },
});
