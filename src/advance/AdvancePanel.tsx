import { Pressable, StyleSheet, Text, View } from 'react-native';

import { deriveAdvance } from '../domain/advance';
import { format, type Money } from '../domain/money';
import type { Lease, Payment } from '../domain/portfolio';
import { getLocale } from '../i18n';
import { adjustStrings as adjust } from './adjustStrings';
import { advanceStrings as s } from './strings';

const rupees = (n: Money) => format(n, getLocale());

// The advance has its own panel and balance, built only from advance payments. It reads nothing from
// the ledger and the ledger reads nothing from it.
export function AdvancePanel({ lease, payments, onSetNonRefundable, onAdjust }: { lease: Lease; payments: Payment[]; onSetNonRefundable: (leaseId: string, nonRefundable: boolean) => void; onAdjust: (leaseId: string) => void }) {
  const a = deriveAdvance(lease, payments);
  const toggle = a.nonRefundable ? s.markRefundable : s.markNonRefundable;
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{s.title}</Text>
      <Text>{s.agreed(rupees(a.agreed))}</Text>
      <Text>{s.received(rupees(a.received))}</Text>
      {a.outstanding > 0 && <Text>{s.outstanding(rupees(a.outstanding))}</Text>}
      {a.adjusted > 0 && <Text>{s.adjusted(rupees(a.adjusted))}</Text>}
      <Text>{s.held(rupees(a.held))}</Text>
      {a.nonRefundable && <Text style={styles.flag}>{s.nonRefundable}</Text>}
      {a.receipts.length === 0 && <Text>{s.noReceipts}</Text>}
      {a.receipts.map((r) => (
        <Text key={r.paymentId}>{s.receipt(r.dateReceived, rupees(r.amount), rupees(r.runningTotal))}</Text>
      ))}
      {a.adjustments.map((x) => (
        <Text key={x.paymentId}>{s.adjustment(x.dateReceived, rupees(x.amount), x.chargeId.slice(-7))}</Text>
      ))}
      {a.held > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={adjust.open} onPress={() => onAdjust(lease.id)}>
          <Text style={styles.link}>{adjust.open}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={toggle} onPress={() => onSetNonRefundable(lease.id, !a.nonRefundable)}>
        <Text style={styles.link}>{toggle}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderTopWidth: 1, borderColor: '#B8B3A3', marginTop: 8, paddingTop: 8, gap: 2 },
  title: { fontWeight: '600' },
  flag: { color: '#8A5A00' },
  link: { color: '#0F4C45', paddingVertical: 8 },
});
