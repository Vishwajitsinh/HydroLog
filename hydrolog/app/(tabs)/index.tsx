import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import RingProgress from '@/src/components/RingProgress';
import {
  useGoalHit,
  useGoalProgress,
  useHydrationStore,
  useTodayTotalMl,
} from '@/src/stores/hydrationStore';
import { colors, radius, spacing } from '@/src/theme';

const QUICK_LOG = [
  { label: '180 ml', ml: 180 },
  { label: '250 ml', ml: 250, primary: true },
  { label: '500 ml', ml: 500 },
];

function getWeekDots(history: Record<string, number>, dailyGoalMl: number) {
  const dots = [];
  const todayDate = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayDate);
    d.setDate(todayDate.getDate() - i);
    const key = d.toISOString().split('T')[0];
    const isToday = i === 0;
    const met = (history[key] ?? 0) >= dailyGoalMl;
    dots.push({ key, isToday, met });
  }
  return dots;
}

export default function HomeScreen() {
  const { name, todayLogs, dailyGoalMl, streakCount, history, logWater, removeLastLog } =
    useHydrationStore();
  const totalMl = useTodayTotalMl();
  const progress = useGoalProgress();
  const goalHit = useGoalHit();

  const [showCelebration, setShowCelebration] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customVal, setCustomVal] = useState('');
  const celebOpacity = useRef(new Animated.Value(0)).current;
  const prevGoalHit = useRef(false);

  useEffect(() => {
    if (goalHit && !prevGoalHit.current) {
      setShowCelebration(true);
      Animated.timing(celebOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    prevGoalHit.current = goalHit;
  }, [goalHit]);

  const handleLog = (ml: number) => {
    logWater(ml);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleUndo = () => {
    if (todayLogs.length === 0) return;
    removeLastLog();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (showCelebration) setShowCelebration(false);
  };

  const handleCustomSubmit = () => {
    const ml = parseInt(customVal, 10);
    if (!isNaN(ml) && ml > 0 && ml <= 2000) {
      handleLog(ml);
      setCustomVal('');
      setShowCustomInput(false);
    } else {
      Alert.alert('Invalid amount', 'Enter a value between 1 and 2000 ml.');
    }
  };

  const weekDots = getWeekDots(history, dailyGoalMl);
  const recentLogs = todayLogs.slice(-4).reverse();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.greeting}>Hi {name || 'there'} 👋</Text>
          <View style={styles.streak}>
            <Text style={styles.streakText}>🔥 {streakCount}</Text>
          </View>
        </View>

        {/* Week dots */}
        <View style={styles.weekRow}>
          {weekDots.map((dot) => (
            <View
              key={dot.key}
              style={[
                styles.dot,
                dot.met ? styles.dotFilled : styles.dotEmpty,
                dot.isToday && styles.dotToday,
              ]}
            />
          ))}
        </View>

        {/* Ring */}
        <RingProgress progress={progress} totalMl={totalMl} goalMl={dailyGoalMl} />

        {/* Quick log */}
        <View style={styles.quickRow}>
          {QUICK_LOG.map(({ label, ml, primary }) => (
            <TouchableOpacity
              key={ml}
              style={[styles.glassBtn, primary && styles.glassBtnPrimary]}
              onPress={() => handleLog(ml)}
              activeOpacity={0.75}
            >
              <Text style={[styles.glassBtnText, primary && styles.glassBtnTextPrimary]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Undo + Custom */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.iconBtn, todayLogs.length === 0 && styles.iconBtnDisabled]}
            onPress={handleUndo}
            disabled={todayLogs.length === 0}
          >
            <Text style={styles.iconBtnText}>↩ Undo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setShowCustomInput(true)}>
            <Text style={styles.iconBtnText}>+ Custom</Text>
          </TouchableOpacity>
        </View>

        {/* Recent log strip */}
        <View style={styles.logStrip}>
          {recentLogs.length > 0 ? (
            <Text style={styles.logStripText}>
              {recentLogs.map((l) => `+${l.ml} ml`).join('  ·  ')}
            </Text>
          ) : (
            <Text style={styles.logStripEmpty}>Tap a button to start logging —</Text>
          )}
        </View>
      </ScrollView>

      {/* Custom input modal */}
      <Modal visible={showCustomInput} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Custom amount</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="number-pad"
              placeholder="ml"
              placeholderTextColor={colors.textSubtle}
              value={customVal}
              onChangeText={setCustomVal}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCustomSubmit}
            />
            <View style={styles.modalRow}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowCustomInput(false); setCustomVal(''); }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirm} onPress={handleCustomSubmit}>
                <Text style={styles.modalConfirmText}>Log it</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Celebration overlay */}
      {showCelebration && (
        <Animated.View style={[styles.celebration, { opacity: celebOpacity }]}>
          <Text style={styles.celEmoji}>🎉</Text>
          <Text style={styles.celTitle}>Goal hit!</Text>
          <Text style={styles.celMsg}>You crushed it, {name}!{'\n'}See you tomorrow. 💧</Text>
          <TouchableOpacity style={styles.celDismiss} onPress={() => setShowCelebration(false)}>
            <Text style={styles.celDismissText}>Close</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primaryLight },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: 40, paddingTop: spacing.md },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  greeting: { fontSize: 18, fontWeight: '600', color: colors.primaryDark },
  streak: { backgroundColor: colors.streakBg, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14 },
  streakText: { fontSize: 13, fontWeight: '600', color: colors.streakText },

  weekRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: spacing.md },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotFilled: { backgroundColor: colors.primary },
  dotEmpty: { backgroundColor: colors.primaryBorder },
  dotToday: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primaryBorder },

  quickRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  glassBtn: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  glassBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  glassBtnText: { fontSize: 13, fontWeight: '600', color: colors.primaryDark },
  glassBtnTextPrimary: { color: colors.white },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  iconBtn: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  iconBtnDisabled: { opacity: 0.4 },
  iconBtnText: { fontSize: 12, fontWeight: '500', color: colors.textSubtle },

  logStrip: {
    marginTop: 8,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 32,
    justifyContent: 'center',
  },
  logStripText: { fontSize: 12, color: colors.textSubtle, textAlign: 'center' },
  logStripEmpty: { fontSize: 12, color: colors.primaryBorder, textAlign: 'center' },

  // Custom modal
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.lg, width: '80%' },
  modalTitle: { fontSize: 17, fontWeight: '600', color: colors.primaryDark, marginBottom: spacing.md, textAlign: 'center' },
  modalInput: {
    borderWidth: 1.5, borderColor: colors.primaryBorder, borderRadius: radius.md,
    paddingVertical: 12, paddingHorizontal: spacing.md,
    fontSize: 28, fontWeight: '700', color: colors.primaryDark,
    textAlign: 'center', marginBottom: spacing.md,
  },
  modalRow: { flexDirection: 'row', gap: 8 },
  modalCancel: { flex: 1, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.primaryBorder, alignItems: 'center' },
  modalCancelText: { color: colors.textSubtle, fontWeight: '500' },
  modalConfirm: { flex: 1, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center' },
  modalConfirmText: { color: colors.white, fontWeight: '600' },

  // Celebration
  celebration: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(230,241,251,0.96)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99,
  },
  celEmoji: { fontSize: 64, marginBottom: spacing.sm },
  celTitle: { fontSize: 28, fontWeight: '700', color: colors.primary, marginBottom: spacing.sm },
  celMsg: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22, marginBottom: spacing.lg },
  celDismiss: {
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.primaryBorder,
    paddingVertical: 12, paddingHorizontal: 32, borderRadius: radius.md,
  },
  celDismissText: { fontSize: 15, fontWeight: '500', color: colors.primary },
});
