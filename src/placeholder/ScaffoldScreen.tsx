// THROWAWAY (ticket 02): proves Clock, Money and localisation wire up end to end.
// Delete when real screens land (ticket 03 onwards).
import { StyleSheet, Text, View } from 'react-native';

import { format, money, type Money } from '../domain/money';
import { formatDate, getLocale, t } from '../i18n';
import { systemClock, type Clock } from '../platform/clock';

type Props = { clock?: Clock; rent?: Money };

export function ScaffoldScreen({ clock = systemClock(), rent = money(25000) }: Props) {
  const locale = getLocale();
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t('scaffold.todayLabel')}</Text>
      <Text style={styles.value}>{formatDate(clock.today(), locale)}</Text>
      <Text style={styles.label}>{t('scaffold.rentLabel')}</Text>
      <Text style={styles.value}>{format(rent, locale)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'flex-start', paddingTop: 64, paddingHorizontal: 24, gap: 4 },
  label: { fontSize: 14, opacity: 0.7 },
  value: { fontSize: 22, fontWeight: '600', marginBottom: 12 },
});
