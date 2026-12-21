import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { restoreRecord } from '../commands/restoreCommands';
import type { CommandContext } from '../commands/rentalCommands';
import { restorableTarget } from '../domain/activity';
import { formatDate, getLocale } from '../i18n';
import { systemClock } from '../platform/clock';
import { usePortfolio } from '../portfolio/usePortfolio';
import { useActivity } from '../portfolio/useActivity';
import { activityStrings as s } from './strings';

// Converts a stored instant to a Karachi calendar date without reading the ambient clock.
const dateOf = (ms: number) => formatDate(systemClock(() => ms).today(), getLocale());

export function ActivityScreen({ ctx, onBack }: { ctx: CommandContext; onBack: () => void }) {
  const { portfolio } = usePortfolio();
  const { status, events } = useActivity(ctx.portfolioId);
  const [failed, setFailed] = useState(false);

  const restore = async (target: { kind: 'payment' | 'charge' | 'lease'; id: string }) => {
    setFailed(false);
    try {
      await restoreRecord(ctx, portfolio, target);
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{s.title}</Text>
      {status === 'offline' && <Text style={styles.note}>{s.offline}</Text>}
      {failed && <Text accessibilityRole="alert" style={styles.note}>{s.restoreFailed}</Text>}
      <ScrollView contentContainerStyle={styles.list}>
        {status !== 'loading' && events.length === 0 && <Text>{s.empty}</Text>}
        {events.map((e) => {
          const target = restorableTarget(e, portfolio, events);
          return (
            <View key={e.id} testID="activity-row" style={styles.row}>
              <Text>{s.describe(e.type, e.amount, e.subject?.kind ?? null)}</Text>
              <Text style={styles.note}>{s.actor(e.by === ctx.uid)}</Text>
              {e.atMs !== null && <Text style={styles.note}>{dateOf(e.atMs)}</Text>}
              {target && (
                <Pressable accessibilityRole="button" accessibilityLabel={s.restore} onPress={() => restore(target)}>
                  <Text style={styles.link}>{s.restore}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={s.back} onPress={onBack}>
        <Text style={styles.link}>{s.back}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  list: { gap: 12 },
  row: { gap: 4, paddingVertical: 8 },
  note: { color: '#6B6B6B' },
  link: { color: '#0F4C45' },
});
