// The home screen (SPEC: Home screen): the collection board and the reminder list in one. It renders
// derived values only; every figure and the ordering come from `deriveHome`.
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { strings as authStrings } from '../auth/strings';
import { deriveHome, type LeaseCard } from '../domain/home';
import { format, type Money } from '../domain/money';
import { getLocale } from '../i18n';
import { paymentStrings as p } from '../payments/strings';
import type { PakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { activityStrings } from '../activity/strings';
import { rentalStrings as r } from '../rentals/strings';
import { homeStrings as s } from './strings';

type Props = {
  today: PakistanDate;
  onRecordPayment: (leaseId: string) => void;
  onAdd: () => void;
  onOpenRentals: () => void;
  onOpenActivity: () => void;
  onSignOut: () => void;
};

const money = (amount: Money) => format(amount, getLocale());

function LeaseRow({ card, onRecordPayment }: { card: LeaseCard; onRecordPayment: (leaseId: string) => void }) {
  return (
    <View testID="home-card" style={[styles.card, card.urgency === 'overdue' && styles.overdue]}>
      <Text style={styles.tenant}>{card.tenantName}</Text>
      {card.places.map((place, i) => (
        <Text key={i}>{place}</Text>
      ))}
      <Text style={styles.state}>{s.state(card.collection)}</Text>
      {card.outstanding > 0 && <Text>{s.outstanding(money(card.outstanding))}</Text>}
      {card.urgency === 'expected-today' && <Text style={styles.note}>{s.expectedToday}</Text>}
      {card.ended && <Text style={styles.note}>{s.endedLease}</Text>}
      {card.expiresOn && <Text style={styles.note}>{s.expiresOn(card.expiresOn)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={p.record} onPress={() => onRecordPayment(card.leaseId)}>
        <Text style={styles.link}>{p.record}</Text>
      </Pressable>
    </View>
  );
}

export function HomeScreen({ today, onRecordPayment, onAdd, onOpenRentals, onOpenActivity, onSignOut }: Props) {
  const { status, portfolio } = usePortfolio();
  const home = deriveHome(portfolio, today);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {status === 'offline' && <Text style={styles.note}>{r.offline}</Text>}
      {status !== 'loading' && <Text style={styles.total}>{s.collectedOfExpected(money(home.collected), money(home.expected))}</Text>}
      <ScrollView contentContainerStyle={styles.list}>
        {status === 'loading' && <Text>{r.loading}</Text>}
        {status !== 'loading' && home.cards.length === 0 && <Text>{s.empty}</Text>}
        {home.cards.map((card) =>
          card.kind === 'lease' ? (
            <LeaseRow key={card.leaseId} card={card} onRecordPayment={onRecordPayment} />
          ) : (
            <View key={card.unitId} testID="home-card" style={styles.card}>
              <Text>{card.place}</Text>
              <Text style={styles.state}>{s.vacant}</Text>
            </View>
          ),
        )}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={r.addRental} onPress={onAdd} style={styles.button}>
        <Text style={styles.buttonText}>{r.addRental}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.rentals} onPress={onOpenRentals}>
        <Text style={styles.link}>{s.rentals}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={activityStrings.open} onPress={onOpenActivity}>
        <Text style={styles.link}>{activityStrings.open}</Text>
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
  total: { fontWeight: '600' },
  note: { color: '#8A5A00' },
  list: { gap: 12 },
  card: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 12, gap: 2 },
  overdue: { borderColor: '#9B2C2C' },
  tenant: { fontWeight: '600' },
  state: { fontWeight: '600' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
