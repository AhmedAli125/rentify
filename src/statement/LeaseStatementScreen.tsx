import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdvancePanel } from '../advance/AdvancePanel';
import { AddChargeScreen } from '../charges/AddChargeScreen';
import { LateFeeOffer } from '../charges/LateFeeOffer';
import { setAdvanceNonRefundable } from '../commands/advanceCommands';
import { deleteCharge } from '../commands/chargeCommands';
import { deleteLease } from '../commands/restoreCommands';
import { deletePayment } from '../commands/paymentCommands';
import type { CommandContext } from '../commands/shared';
import { LeaseTermsScreen, type TermsMode } from '../lease/LeaseTermsScreen';
import { expectedPayDay } from '../domain/expectedPayDay';
import { deriveStatement } from '../domain/ledger';
import { format } from '../domain/money';
import { formatDate, getLocale } from '../i18n';
import type { PakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { describeExpectedPayDay } from '../rentals/expectedPayDayWords';
import { statementStrings as s } from './strings';

const rupees = (n: number) => format(n as never, getLocale());
const dateText = (d: string) => formatDate(d as PakistanDate, getLocale());

/**
 * One lease in full: every charge and payment with the running balance. It computes nothing; every
 * figure comes from `deriveStatement`. The advance is not part of it and keeps its own panel.
 */
export function LeaseStatementScreen({ ctx, leaseId, today, onAdjustFromAdvance, onBack }: { ctx: CommandContext; leaseId: string; today: PakistanDate; onAdjustFromAdvance: (leaseId: string) => void; onBack: () => void }) {
  const { portfolio } = usePortfolio();
  const [adding, setAdding] = useState<'repair' | 'late-fee' | null>(null);
  const [terms, setTerms] = useState<TermsMode | null>(null);
  const lease = portfolio.leases.find((l) => l.id === leaseId);
  if (!lease) return null;
  if (terms) return <LeaseTermsScreen ctx={ctx} leaseId={leaseId} mode={terms} onDone={() => setTerms(null)} />;
  if (adding) return <AddChargeScreen ctx={ctx} leaseId={leaseId} today={today} initialKind={adding} onDone={() => setAdding(null)} />;

  const tenant = portfolio.tenants.find((t) => t.id === lease.tenantId)?.name ?? '';
  const statement = deriveStatement(lease, portfolio.charges, portfolio.payments, today);
  const payDay = expectedPayDay(lease, portfolio.payments, portfolio.charges);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      <Text style={styles.tenant}>{tenant}</Text>
      <Text>{describeExpectedPayDay(payDay, lease.expectedPayDayOverride != null, getLocale())}</Text>
      <LateFeeOffer leaseId={leaseId} today={today} onAccept={() => setAdding('late-fee')} />
      <ScrollView contentContainerStyle={styles.list}>
        {statement.entries.length === 0 && <Text>{s.empty}</Text>}
        {statement.entries.map((e) => (
          <View key={`${e.kind}-${e.id}`} testID="statement-row" style={styles.row}>
            <Text>{e.kind === 'charge' ? s.charged(e.category, dateText(e.date)) : s.paid(e.method, dateText(e.date))}</Text>
            <Text style={styles.tenant}>{rupees(e.amount)}</Text>
            {e.kind === 'payment' && <Text style={styles.note}>{s.recordedBy(e.recordedBy === ctx.uid)}</Text>}
            {e.kind === 'payment' && e.note !== '' && <Text style={styles.note}>{e.note}</Text>}
            <Text style={styles.note}>{s.balance(rupees(e.balance))}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={s.deleteEntry} onPress={() => void (e.kind === 'payment' ? deletePayment(ctx, e.id) : deleteCharge(ctx, e.id))}>
              <Text style={styles.link}>{s.deleteEntry}</Text>
            </Pressable>
          </View>
        ))}
        <AdvancePanel lease={lease} payments={portfolio.payments} onSetNonRefundable={(id, flag) => void setAdvanceNonRefundable(ctx, id, flag)} onAdjust={onAdjustFromAdvance} />
      <Pressable accessibilityRole="button" accessibilityLabel={s.raiseRent} onPress={() => setTerms('raise')}>
        <Text style={styles.link}>{s.raiseRent}</Text>
      </Pressable>
      {lease.endDate !== null && (
        <Pressable accessibilityRole="button" accessibilityLabel={s.extendLease} onPress={() => setTerms('extend')}>
          <Text style={styles.link}>{s.extendLease}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={s.payDay} onPress={() => setTerms('payDay')}>
        <Text style={styles.link}>{s.payDay}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.deleteLease} onPress={() => void deleteLease(ctx, leaseId).then(onBack)}>
        <Text style={styles.link}>{s.deleteLease}</Text>
      </Pressable>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={s.addCharge} onPress={() => setAdding('repair')}>
        <Text style={styles.link}>{s.addCharge}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.back} onPress={onBack}>
        <Text style={styles.link}>{s.back}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  tenant: { fontWeight: '600' },
  note: { color: '#6B6757' },
  list: { gap: 8 },
  row: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 12, gap: 2 },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
