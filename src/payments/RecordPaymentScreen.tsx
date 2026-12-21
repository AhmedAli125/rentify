import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { type PaymentInput, PaymentError, paymentWarnings, recordPayment } from '../commands/paymentCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { deriveLedger } from '../domain/ledger';
import { money } from '../domain/money';
import { PAYMENT_METHODS, type PaymentMethod } from '../domain/portfolio';
import { usePortfolio } from '../portfolio/usePortfolio';
import { pakistanDate, type PakistanDate } from '../platform/clock';
import { type PaymentFormError, paymentStrings as s } from './strings';

export function RecordPaymentScreen({ ctx, leaseId, today, onDone }: { ctx: CommandContext; leaseId: string; today: PakistanDate; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [dateReceived, setDateReceived] = useState<string>(today);
  const [note, setNote] = useState('');
  const [advance, setAdvance] = useState(false);
  const [error, setError] = useState<PaymentFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const lease = portfolio.leases.find((l) => l.id === leaseId);
  const lines = lease ? deriveLedger(lease, portfolio.charges, portfolio.payments, today).lines : [];
  // One tap: the oldest charge still unpaid, or the latest if everything is paid (an overpay warning follows).
  const charge = lines.find((l) => l.unpaid > 0) ?? lines[lines.length - 1];
  const toAdvance = advance || !charge;

  // Null while the form does not yet describe a payment (blank or malformed fields).
  const draft = (): PaymentInput | null => {
    const digits = amount.trim().replace(/,/g, '');
    if (!/^\d+$/.test(digits)) return null;
    let received: PakistanDate;
    try {
      received = pakistanDate(dateReceived.trim());
    } catch {
      return null;
    }
    return {
      leaseId, amount: money(Number(digits)), method, dateReceived: received, note,
      target: toAdvance ? { kind: 'advance' } : { kind: 'charge', chargeId: charge.chargeId },
    };
  };
  const live = draft();
  const warnings = live ? paymentWarnings(portfolio, live, today) : [];

  async function save() {
    setError(null);
    if (!live) {
      try {
        pakistanDate(dateReceived.trim());
      } catch {
        return setError('date-invalid');
      }
      return setError('amount-invalid');
    }
    setBusy(true);
    try {
      await recordPayment(ctx, portfolio, live, today);
      onDone();
    } catch (e) {
      setError(e instanceof PaymentError ? e.code : 'unknown');
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {!charge && <Text>{s.noCharges}</Text>}
      {charge && (
        <Pressable accessibilityRole="button" accessibilityLabel={advance ? s.toRent : s.toAdvance} onPress={() => setAdvance(!advance)}>
          <Text style={styles.link}>{advance ? s.toRent : s.toAdvance}</Text>
        </Pressable>
      )}
      <TextInput accessibilityLabel={s.amount} placeholder={s.amount} value={amount} onChangeText={setAmount} keyboardType="number-pad" style={styles.input} />
      <Text>{s.methodLabel}</Text>
      <View style={styles.methods}>
        {PAYMENT_METHODS.map((m) => (
          <Pressable key={m} accessibilityRole="button" accessibilityLabel={s.method(m)} accessibilityState={{ selected: method === m }} onPress={() => setMethod(m)} style={[styles.choice, method === m && styles.chosen]}>
            <Text>{s.method(m)}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput accessibilityLabel={s.dateReceived} placeholder={s.dateReceived} value={dateReceived} onChangeText={setDateReceived} style={styles.input} />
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
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 10 },
  chosen: { backgroundColor: '#DCE9E6', borderColor: '#0F4C45' },
  warning: { color: '#8A5A00' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
