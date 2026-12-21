import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { strings as authStrings } from '../auth/strings';
import { format } from '../domain/money';
import { listRentals } from '../domain/portfolio';
import { getLocale } from '../i18n';
import { usePortfolio } from '../portfolio/usePortfolio';
import type { PakistanDate } from '../platform/clock';
import { rentalStrings as s } from './strings';

export function RentalsListScreen({ today, onAdd, onSignOut }: { today: PakistanDate; onAdd: () => void; onSignOut: () => void }) {
  const { status, portfolio } = usePortfolio();
  const rows = listRentals(portfolio, today);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {status === 'offline' && <Text style={styles.note}>{s.offline}</Text>}
      <ScrollView contentContainerStyle={styles.list}>
        {status === 'loading' && <Text>{s.loading}</Text>}
        {status !== 'loading' && rows.length === 0 && <Text>{s.empty}</Text>}
        {rows.map((row) => (
          <View key={row.leaseId} style={styles.row}>
            <Text style={styles.tenant}>{row.tenantName}</Text>
            {row.places.map((place, i) => (
              <Text key={i}>{place}</Text>
            ))}
            <Text>{format(row.rent, getLocale())}</Text>
          </View>
        ))}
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
