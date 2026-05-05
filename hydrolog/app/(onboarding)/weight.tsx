import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { colors, radius, spacing } from '@/src/theme';

export default function WeightScreen() {
  const router = useRouter();
  const [weight, setWeight] = useState('');
  const store = useHydrationStore();

  const weightNum = parseFloat(weight);
  const isValid = !isNaN(weightNum) && weightNum > 20 && weightNum < 300;
  const dailyGoal = isValid ? Math.round(weightNum * 35) : 0;

  const handleComplete = () => {
    if (!isValid) return;
    store.setProfile(store.name, weightNum);
    store.completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.step}>2 of 2</Text>
      <Text style={styles.title}>Your weight?</Text>
      <Text style={styles.subtitle}>We calculate your daily water goal as 35 ml per kg.</Text>

      <TextInput
        style={styles.input}
        placeholder="e.g. 70"
        placeholderTextColor={colors.textSubtle}
        value={weight}
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={handleComplete}
      />
      <Text style={styles.unit}>kg</Text>

      {isValid && (
        <View style={styles.goalBox}>
          <Text style={styles.goalLabel}>Your daily goal</Text>
          <Text style={styles.goalValue}>{dailyGoal} ml</Text>
          <Text style={styles.goalNote}>{weightNum} kg × 35 ml/kg</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.button, !isValid && styles.buttonDisabled]}
        onPress={handleComplete}
        disabled={!isValid}
      >
        <Text style={styles.buttonText}>Start tracking 🎉</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  step: {
    fontSize: 13,
    color: colors.textSubtle,
    marginBottom: spacing.sm,
    fontWeight: '500',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.primaryDark,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSubtle,
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    fontSize: 32,
    fontWeight: '700',
    color: colors.primaryDark,
    marginBottom: 4,
    textAlign: 'center',
  },
  unit: {
    textAlign: 'center',
    color: colors.textSubtle,
    fontSize: 14,
    marginBottom: spacing.md,
  },
  goalBox: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  goalLabel: {
    fontSize: 12,
    color: colors.textSubtle,
    marginBottom: 4,
  },
  goalValue: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.primary,
  },
  goalNote: {
    fontSize: 12,
    color: colors.textSubtle,
    marginTop: 2,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: colors.primaryBorder,
  },
  buttonText: {
    color: colors.white,
    fontSize: 17,
    fontWeight: '600',
  },
});
