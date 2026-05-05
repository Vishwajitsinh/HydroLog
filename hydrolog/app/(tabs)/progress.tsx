import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { colors, radius, spacing } from '@/src/theme';

function formatDate(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function ProgressScreen() {
  const { history, dailyGoalMl, todayLogs } = useHydrationStore();
  const todayKey = new Date().toISOString().split('T')[0];
  const todayTotal = todayLogs.reduce((s, l) => s + l.ml, 0);

  const allEntries: Array<{ date: string; ml: number; isToday: boolean }> = [
    { date: todayKey, ml: todayTotal, isToday: true },
    ...Object.entries(history)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 29)
      .map(([date, ml]) => ({ date, ml, isToday: false })),
  ];

  const hasData = todayTotal > 0 || Object.keys(history).length > 0;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Progress</Text>
        <Text style={styles.pageSubtitle}>Last 30 days · goal {dailyGoalMl} ml/day</Text>

        {!hasData && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>💧</Text>
            <Text style={styles.emptyText}>Log some water and your history will appear here.</Text>
          </View>
        )}

        {allEntries.filter((e) => e.ml > 0 || e.isToday).map(({ date, ml, isToday }) => {
          const pct = Math.min(ml / dailyGoalMl, 1);
          const met = ml >= dailyGoalMl;
          return (
            <View key={date} style={styles.row}>
              <View style={styles.rowLeft}>
                <Text style={styles.rowDate}>{isToday ? 'Today' : formatDate(date)}</Text>
                <Text style={styles.rowMl}>{ml} ml</Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${pct * 100}%` as any },
                    met && styles.barFillMet,
                  ]}
                />
              </View>
              {met && <Text style={styles.tick}>✓</Text>}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: 40, paddingTop: spacing.md },
  pageTitle: { fontSize: 26, fontWeight: '700', color: colors.primaryDark, marginBottom: 2 },
  pageSubtitle: { fontSize: 13, color: colors.textSubtle, marginBottom: spacing.lg },

  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyEmoji: { fontSize: 48, marginBottom: spacing.md },
  emptyText: { fontSize: 14, color: colors.textSubtle, textAlign: 'center', lineHeight: 20 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: 8,
    gap: 10,
  },
  rowLeft: { width: 100 },
  rowDate: { fontSize: 13, fontWeight: '600', color: colors.text },
  rowMl: { fontSize: 11, color: colors.textSubtle, marginTop: 2 },
  barTrack: {
    flex: 1,
    height: 8,
    backgroundColor: colors.primaryBorder,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 4,
  },
  barFillMet: { backgroundColor: colors.success },
  tick: { fontSize: 14, color: colors.success, fontWeight: '700', width: 16 },
});
