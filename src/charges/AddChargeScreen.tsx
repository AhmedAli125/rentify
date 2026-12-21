import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ChargeError, addCharge } from '../commands/chargeCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { money } from '../domain/money';
import { MANUAL_CHARGE_KINDS, type ManualChargeKind } from '../domain/portfolio';
import type { PakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { type ChargeFormError, chargeStrings as s } from './strings';

/** Repair, late fee or other, with a typed amount. Rent is generated, so it is not offered. */
export function AddChargeScreen({ ctx, leaseId, today, initialKind = 'repair', onDone }: {
  ctx: CommandContext; leaseId: string; today: PakistanDate; initialKind?: ManualChargeKind; onDone: () => void;
}) {
  const { portfolio } = usePortfolio();
  const [kind, setKind] = useState<ManualChargeKind>(initialKind);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<ChargeFormError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setError(null);
    const digits = amount.trim().replace(/,/g, '');
    if (!/^\d+$/.test(digits)) return setError('amount-invalid');
    setBusy(true);
    try {
      await addCharge(ctx, portfolio, { leaseId, kind, amount: money(Number(digits)), note }, today);
      onDone();
    } catch (e) {
      setError(e instanceof ChargeError ? e.code : 'unknown');
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      <Text>{s.kind}</Text>
      <View style={styles.kinds}>
        {MANUAL_CHARGE_KINDS.map((k) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={s.kindName(k)} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={[styles.choice, kind === k && styles.chosen]}>
            <Text>{s.kindName(k)}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput accessibilityLabel={s.amount} placeholder={s.amount} value={amount} onChangeText={setAmount} keyboardType="number-pad" style={styles.input} />
      <TextInput accessibilityLabel={s.note} placeholder={s.note} value={note} onChangeText={setNote} multiline style={styles.input} />
      {error && <Text style={styles.error}>{s.error(error)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={s.save} disabled={busy} onPress={save} style={styles.button}>
        <Text style={styles.buttonText}>{s.save}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.cancel} onPress={onDone}>
        <Text style={styles.link}>{s.cancel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 10 },
  chosen: { backgroundColor: '#DCE9E6', borderColor: '#0F4C45' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
