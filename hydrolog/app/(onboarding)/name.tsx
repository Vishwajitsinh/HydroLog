import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { colors, radius, spacing } from '@/src/theme';

export default function NameScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const store = useHydrationStore();

  const handleNext = () => {
    if (!name.trim()) return;
    store.setProfile(name.trim(), store.weightKg ?? 70);
    router.push('/(onboarding)/weight');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.step}>1 of 2</Text>
      <Text style={styles.title}>What's your name?</Text>
      <Text style={styles.subtitle}>We'll use it to greet you on the home screen.</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Vishwajitsinh"
        placeholderTextColor={colors.textSubtle}
        value={name}
        onChangeText={setName}
        autoFocus
        returnKeyType="next"
        onSubmitEditing={handleNext}
      />
      <TouchableOpacity
        style={[styles.button, !name.trim() && styles.buttonDisabled]}
        onPress={handleNext}
        disabled={!name.trim()}
      >
        <Text style={styles.buttonText}>Next →</Text>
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
    fontSize: 17,
    color: colors.text,
    marginBottom: spacing.md,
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
