import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { adjustFromAdvance, AdvanceAdjustmentError, adjustmentWarnings } from '../commands/advanceCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { deriveAdvance } from '../domain/advance';
import { deriveLedger } from '../domain/ledger';
import { format, money } from '../domain/money';
import { getLocale } from '../i18n';
import type { PakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { type AdjustFormError, adjustStrings as s } from './adjustStrings';

// Settle a month's rent out of the advance. No cash is involved; the advance held goes down.
export function AdjustFromAdvanceScreen({ ctx, leaseId, today, onDone }: { ctx: CommandContext; leaseId: string; today: PakistanDate; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<AdjustFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const lease = portfolio.leases.find((l) => l.id === leaseId);
  const lines = lease ? deriveLedger(lease, portfolio.charges, portfolio.payments, today).lines : [];
  const held = lease ? deriveAdvance(lease, portfolio.payments).held : money(0);
  // Default: the oldest month still unpaid, or the latest if all are paid (a warning follows).
  const chargeId = picked ?? (lines.find((l) => l.unpaid > 0) ?? lines[lines.length - 1])?.chargeId;

  const digits = amount.trim().replace(/,/g, '');
  const live = chargeId && /^\d+$/.test(digits) ? { leaseId, chargeId, amount: money(Number(digits)), note } : null;
  const warnings = live ? adjustmentWarnings(portfolio, live) : [];

  async function save() {
    setError(null);
    if (!live) return setError('amount-invalid');
    setBusy(true);
    try {
      await adjustFromAdvance(ctx, portfolio, live, today);
      onDone();
    } catch (e) {
      setError(e instanceof AdvanceAdjustmentError ? e.code : 'unknown');
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      <Text>{s.held(format(held, getLocale()))}</Text>
      {lines.length === 0 && <Text>{s.noCharges}</Text>}
      {lines.map((l) => (
        <Pressable key={l.chargeId} accessibilityRole="button" accessibilityLabel={s.charge(l.month)} accessibilityState={{ selected: chargeId === l.chargeId }} onPress={() => setPicked(l.chargeId)} style={[styles.choice, chargeId === l.chargeId && styles.chosen]}>
          <Text>{s.charge(l.month)}</Text>
        </Pressable>
      ))}
      <TextInput accessibilityLabel={s.amount} placeholder={s.amount} value={amount} onChangeText={setAmount} keyboardType="number-pad" style={styles.input} />
      <TextInput accessibilityLabel={s.note} placeholder={s.note} value={note} onChangeText={setNote} multiline style={styles.input} />
      {warnings.map((w) => (
        <Text key={w.code} style={styles.warning}>{s.warning(w)}</Text>
      ))}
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
  choice: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 10 },
  chosen: { backgroundColor: '#DCE9E6', borderColor: '#0F4C45' },
  warning: { color: '#8A5A00' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
