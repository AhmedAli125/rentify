import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { extendLease, LeaseError, raiseRent, setExpectedPayDayOverride } from '../commands/leaseCommands';
import type { CommandContext } from '../commands/shared';
import { money } from '../domain/money';
import { pakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { type TermsFormError, termsStrings as s } from './termsStrings';

export type TermsMode = 'raise' | 'extend' | 'payDay';

/** One small form per change to a running lease's terms. Each goes through its command; none computes anything. */
export function LeaseTermsScreen({ ctx, leaseId, mode, onDone }: { ctx: CommandContext; leaseId: string; mode: TermsMode; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const lease = portfolio.leases.find((l) => l.id === leaseId);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [error, setError] = useState<TermsFormError | null>(null);
  const [kept, setKept] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!lease) return null;

  async function save() {
    if (!lease) return;
    setError(null);
    setBusy(true);
    try {
      if (mode === 'raise') {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(first.trim())) throw new LocalError('month-invalid');
        const digits = second.trim().replace(/,/g, '');
        if (!/^\d+$/.test(digits)) throw new LocalError('amount-invalid');
        const result = await raiseRent(ctx, lease, { effectiveFrom: first.trim(), amount: money(Number(digits)) }, portfolio);
        if (result.kept.length > 0) {
          setKept(result.kept);
          setBusy(false);
          return;
        }
      } else if (mode === 'extend') {
        let date;
        try {
          date = pakistanDate(first.trim());
        } catch {
          throw new LocalError('date-invalid');
        }
        await extendLease(ctx, lease, date);
      } else {
        const typed = first.trim();
        if (typed !== '' && !/^\d+$/.test(typed)) throw new LocalError('day-invalid');
        await setExpectedPayDayOverride(ctx, lease, typed === '' ? null : Number(typed));
      }
      onDone();
    } catch (e) {
      setError(e instanceof LeaseError || e instanceof LocalError ? e.code : 'unknown');
      setBusy(false);
    }
  }

  if (kept) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{s.raiseTitle}</Text>
        <Text style={styles.warning}>{s.kept(kept.join(', '))}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={s.ok} onPress={onDone} style={styles.button}>
          <Text style={styles.buttonText}>{s.ok}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const form = {
    raise: { title: s.raiseTitle, save: s.raiseSave },
    extend: { title: s.extendTitle, save: s.extendSave },
    payDay: { title: s.payTitle, save: s.paySave },
  }[mode];
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{form.title}</Text>
      <TextInput
        accessibilityLabel={mode === 'raise' ? s.month : mode === 'extend' ? s.newEnd : s.day}
        placeholder={mode === 'raise' ? s.month : mode === 'extend' ? s.newEnd : s.day}
        value={first}
        onChangeText={setFirst}
        keyboardType={mode === 'payDay' ? 'number-pad' : 'default'}
        style={styles.input}
      />
      {mode === 'raise' && (
        <TextInput accessibilityLabel={s.amount} placeholder={s.amount} value={second} onChangeText={setSecond} keyboardType="number-pad" style={styles.input} />
      )}
      {error && <Text accessibilityRole="alert" style={styles.error}>{s.error(error)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={form.save} disabled={busy} onPress={save} style={styles.button}>
        <Text style={styles.buttonText}>{form.save}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.cancel} onPress={onDone}>
        <Text style={styles.link}>{s.cancel}</Text>
      </Pressable>
    </ScrollView>
  );
}

class LocalError extends Error {
  constructor(readonly code: 'month-invalid' | 'date-invalid' | 'amount-invalid' | 'day-invalid') {
    super(code);
  }
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  warning: { color: '#8A5A00' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
