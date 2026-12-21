import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { settleLease, SettlementError } from '../commands/settlementCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { format, money, type Money } from '../domain/money';
import { deriveSettlement, type Deduction, type SettlementView } from '../domain/settlement';
import { getLocale } from '../i18n';
import { usePortfolio } from '../portfolio/usePortfolio';
import type { PakistanDate } from '../platform/clock';
import { type SettlementFormError, settlementStrings as s } from './strings';

const KNOWN = { 'lease-not-found': 1, 'lease-running': 1, 'already-settled': 1, 'deduction-invalid': 1 };
const rupees = (n: Money) => format(n, getLocale());

function Figures({ view }: { view: SettlementView }) {
  return (
    <View style={styles.block}>
      <Text>{s.advanceHeld(rupees(view.advanceHeld))}</Text>
      <Text>{s.arrears(rupees(view.arrears))}</Text>
      {view.deductions.map((d, i) => (
        <Text key={i}>{s.deduction(d.description, rupees(d.amount))}</Text>
      ))}
      <Text>{s.owed(rupees(view.owed))}</Text>
      {view.nonRefundable ? <Text style={styles.bold}>{s.nonRefundable(rupees(view.forfeited))}</Text> : view.refund > 0 && <Text style={styles.bold}>{s.handBack(rupees(view.refund))}</Text>}
      {view.tenantOwes > 0 && <Text style={styles.bold}>{s.tenantOwes(rupees(view.tenantOwes))}</Text>}
      {!view.nonRefundable && view.refund === 0 && view.tenantOwes === 0 && <Text>{s.nothingToSettle}</Text>}
    </View>
  );
}

/**
 * The settlement of an ended lease: a working form until it is made, then only a record. Reads the
 * figures from deriveSettlement; the same function the command uses, so what is shown is what is saved.
 */
export function SettlementScreen({ ctx, leaseId, today, onDone }: { ctx: CommandContext; leaseId: string; today: PakistanDate; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<SettlementFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const lease = portfolio.leases.find((l) => l.id === leaseId);
  const tenant = portfolio.tenants.find((t) => t.id === lease?.tenantId);
  const made = portfolio.settlements.find((x) => x.leaseId === leaseId);

  const back = (
    <Pressable accessibilityRole="button" accessibilityLabel={s.back} onPress={onDone}>
      <Text style={styles.link}>{s.back}</Text>
    </Pressable>
  );

  if (made) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{s.title}</Text>
        {tenant && <Text style={styles.bold}>{tenant.name}</Text>}
        <Text>{s.settledOn(made.settledOn)}</Text>
        <Figures view={made} />
        <Text style={styles.note}>{s.frozenNote}</Text>
        {back}
      </ScrollView>
    );
  }
  if (!lease) return <ScrollView contentContainerStyle={styles.container}><Text>{s.error('lease-not-found')}</Text>{back}</ScrollView>;

  const view = deriveSettlement(lease, portfolio.charges, portfolio.payments, deductions, today);

  function add() {
    const typed = amount.trim().replace(/,/g, '');
    if (description.trim() === '' || !/^\d+$/.test(typed) || Number(typed) <= 0) return setError('deduction-invalid');
    setError(null);
    setDeductions([...deductions, { description: description.trim(), amount: money(Number(typed)) }]);
    setDescription('');
    setAmount('');
  }

  async function confirm() {
    setError(null);
    setBusy(true);
    try {
      await settleLease(ctx, portfolio, { leaseId, deductions }, today);
    } catch (e) {
      setError(e instanceof SettlementError && e.code in KNOWN ? e.code : 'unknown');
    }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {tenant && <Text style={styles.bold}>{tenant.name}</Text>}
      <Figures view={view} />
      <Text style={styles.bold}>{s.deductionsHeading}</Text>
      <TextInput accessibilityLabel={s.deductionDescription} placeholder={s.deductionDescription} value={description} onChangeText={setDescription} style={styles.input} />
      <TextInput accessibilityLabel={s.deductionAmount} placeholder={s.deductionAmount} value={amount} onChangeText={setAmount} keyboardType="number-pad" style={styles.input} />
      <Pressable accessibilityRole="button" accessibilityLabel={s.addDeduction} onPress={add}>
        <Text style={styles.link}>{s.addDeduction}</Text>
      </Pressable>
      {error && <Text style={styles.error}>{s.error(error)}</Text>}
      <Text style={styles.note}>{s.confirmWarning}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={s.confirm} disabled={busy} onPress={confirm} style={styles.button}>
        <Text style={styles.buttonText}>{s.confirm}</Text>
      </Pressable>
      {back}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  bold: { fontWeight: '600' },
  block: { gap: 4 },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  note: { color: '#8A5A00' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
