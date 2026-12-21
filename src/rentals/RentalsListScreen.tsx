import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdvancePanel } from '../advance/AdvancePanel';
import { strings as authStrings } from '../auth/strings';
import { deriveLedger } from '../domain/ledger';
import { format } from '../domain/money';
import { listRentals } from '../domain/portfolio';
import { getLocale } from '../i18n';
import { usePortfolio } from '../portfolio/usePortfolio';
import type { PakistanDate } from '../platform/clock';
import { paymentStrings as p } from '../payments/strings';
import { leaseStrings as l } from '../lease/strings';
import { settlementStrings as se } from '../settlement/strings';
import { statementStrings as st } from '../statement/strings';
import { rentalStrings as s } from './strings';

export type RentalActions = {
  onAdd: () => void;
  onSignOut: () => void;
  onRecordPayment: (leaseId: string) => void;
  onSetNonRefundable: (leaseId: string, nonRefundable: boolean) => void;
  onAdjustFromAdvance: (leaseId: string) => void;
  onEndLease: (leaseId: string) => void;
  onOpenStatement: (leaseId: string) => void;
  onSettle: (leaseId: string) => void;
};

export function RentalsListScreen({ today, actions }: { today: PakistanDate; actions: RentalActions }) {
  const { onAdd, onSignOut, onRecordPayment, onSetNonRefundable, onAdjustFromAdvance, onEndLease, onOpenStatement, onSettle } = actions;
  const { status, portfolio } = usePortfolio();
  const rows = listRentals(portfolio, today);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {status === 'offline' && <Text style={styles.note}>{s.offline}</Text>}
      <ScrollView contentContainerStyle={styles.list}>
        {status === 'loading' && <Text>{s.loading}</Text>}
        {status !== 'loading' && rows.length === 0 && <Text>{s.empty}</Text>}
        {rows.map((row) => {
          const lease = portfolio.leases.find((l) => l.id === row.leaseId)!;
          const ledger = deriveLedger(lease, portfolio.charges, portfolio.payments, today);
          return (
          <View key={row.leaseId} style={styles.row}>
            <Text style={styles.tenant}>{row.tenantName}</Text>
            {row.places.map((place, i) => (
              <Text key={i}>{place}</Text>
            ))}
            <Text>{format(row.rent, getLocale())}</Text>
            {row.endsOn && <Text style={styles.note}>{s.endsOn(row.endsOn)}</Text>}
            {row.endedOn && <Text style={styles.note}>{s.endedOn(row.endedOn)}</Text>}
            <Text>{ledger.remaining > 0 ? p.remaining(format(ledger.remaining, getLocale())) : p.settled}</Text>
            {ledger.arrears > 0 && <Text style={styles.note}>{p.arrears(format(ledger.arrears, getLocale()))}</Text>}
            {ledger.credit > 0 && <Text>{p.credit(format(ledger.credit, getLocale()))}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={p.record} onPress={() => onRecordPayment(row.leaseId)}>
              <Text style={styles.link}>{p.record}</Text>
            </Pressable>
            {!row.endedOn && (
              <Pressable accessibilityRole="button" accessibilityLabel={l.open} onPress={() => onEndLease(row.leaseId)}>
                <Text style={styles.link}>{l.open}</Text>
              </Pressable>
            )}
            {row.endedOn && (
              <Pressable accessibilityRole="button" accessibilityLabel={portfolio.settlements.some((x) => x.leaseId === row.leaseId) ? se.view : se.open} onPress={() => onSettle(row.leaseId)}>
                <Text style={styles.link}>{portfolio.settlements.some((x) => x.leaseId === row.leaseId) ? se.view : se.open}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={st.open} onPress={() => onOpenStatement(row.leaseId)}>
              <Text style={styles.link}>{st.open}</Text>
            </Pressable>
            <AdvancePanel lease={lease} payments={portfolio.payments} onSetNonRefundable={onSetNonRefundable} onAdjust={onAdjustFromAdvance} />
          </View>
          );
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={s.addRental} onPress={onAdd} style={styles.button}>
        <Text style={styles.buttonText}>{s.addRental}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={authStrings.signOut} onPress={onSignOut}>
        <Text style={styles.link}>{authStrings.signOut}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  note: { color: '#8A5A00' },
  list: { gap: 12 },
  row: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 12, gap: 2 },
  tenant: { fontWeight: '600' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
