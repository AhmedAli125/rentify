import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { overwriteChargeAmount } from '../commands/chargeCommands';
import { endLease, LeaseError } from '../commands/leaseCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { planEnd } from '../domain/leaseEnd';
import { format, money } from '../domain/money';
import { getLocale } from '../i18n';
import { usePortfolio } from '../portfolio/usePortfolio';
import { pakistanDate, type PakistanDate } from '../platform/clock';
import { type EndLeaseFormError, leaseStrings as s } from './strings';

const KNOWN = { 'end-before-start': 1, 'end-not-earlier': 1, 'already-ended': 1, 'lease-not-found': 1 };
const rupees = (amount: number) => format(money(amount), getLocale());

/** Ending is one deliberate screen: the last day of the lease, the proposed last month, and a warning if money is owed. */
export function EndLeaseScreen({ ctx, leaseId, today, onDone }: { ctx: CommandContext; leaseId: string; today: PakistanDate; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const [endDate, setEndDate] = useState<string>(today);
  const [finalAmount, setFinalAmount] = useState('');
  const [error, setError] = useState<EndLeaseFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const lease = portfolio.leases.find((l) => l.id === leaseId);
  const tenant = portfolio.tenants.find((t) => t.id === lease?.tenantId);
  let date: PakistanDate | null = null;
  try {
    date = pakistanDate(endDate.trim());
  } catch {
    date = null;
  }
  const plan = lease && date && date >= lease.startDate ? planEnd(portfolio, lease, date, today) : null;

  async function save() {
    setError(null);
    if (!date) return setError('date-invalid');
    const typed = finalAmount.trim().replace(/,/g, '');
    if (typed !== '' && !/^\d+$/.test(typed)) return setError('amount-invalid');
    setBusy(true);
    try {
      await endLease(ctx, portfolio, leaseId, date, today);
      if (typed !== '' && plan?.finalCharge) await overwriteChargeAmount(ctx, plan.finalCharge.id, money(Number(typed)));
      onDone();
    } catch (e) {
      setError(e instanceof LeaseError && e.code in KNOWN ? (e.code as EndLeaseFormError) : 'unknown');
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {tenant && <Text style={styles.tenant}>{tenant.name}</Text>}
      <TextInput accessibilityLabel={s.date} placeholder={s.date} value={endDate} onChangeText={setEndDate} style={styles.input} />
      {plan?.finalCharge && <Text>{s.finalMonth(rupees(plan.finalCharge.proposedAmount))}</Text>}
      {plan?.finalCharge && (
        <TextInput accessibilityLabel={s.finalAmount} placeholder={s.finalAmount} value={finalAmount} onChangeText={setFinalAmount} keyboardType="number-pad" style={styles.input} />
      )}
      {plan && plan.arrears > 0 && <Text style={styles.warning}>{s.arrearsWarning(rupees(plan.arrears))}</Text>}
      {error && <Text style={styles.error}>{s.error(error)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={s.confirm} disabled={busy} onPress={save} style={styles.button}>
        <Text style={styles.buttonText}>{s.confirm}</Text>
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
  tenant: { fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  warning: { color: '#8A5A00' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
