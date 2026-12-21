import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { lateFeeOffer } from '../domain/ledger';
import type { PakistanDate } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { chargeStrings as s } from './strings';

/**
 * Points out that a lease is late. Accepting only opens the add-charge form (the landlord still types
 * the amount and saves); ignoring hides it. The app never adds a late fee itself.
 */
export function LateFeeOffer({ leaseId, today, onAccept }: { leaseId: string; today: PakistanDate; onAccept: () => void }) {
  const { portfolio } = usePortfolio();
  const [ignored, setIgnored] = useState(false);
  const lease = portfolio.leases.find((l) => l.id === leaseId && !l.deleted);
  if (ignored || !lease || !lateFeeOffer(lease, portfolio.charges, portfolio.payments, today)) return null;
  return (
    <View style={styles.box}>
      <Text>{s.lateOffer}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={s.lateOfferAccept} onPress={onAccept}>
        <Text style={styles.link}>{s.lateOfferAccept}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.lateOfferIgnore} onPress={() => setIgnored(true)}>
        <Text style={styles.link}>{s.lateOfferIgnore}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: '#8A5A00', borderRadius: 8, padding: 12, gap: 8 },
  link: { color: '#0F4C45', paddingVertical: 4 },
});
