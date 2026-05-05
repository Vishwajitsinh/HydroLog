import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import 'react-native-reanimated';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { colors } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [hydrated, setHydrated] = useState(false);
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);
  const checkAndResetDay = useHydrationStore((s) => s.checkAndResetDay);

  useEffect(() => {
    const finish = () => {
      checkAndResetDay();
      setHydrated(true);
      SplashScreen.hideAsync();
    };
    if (useHydrationStore.persist.hasHydrated()) {
      finish();
    } else {
      const unsub = useHydrationStore.persist.onFinishHydration(finish);
      return unsub;
    }
  }, []);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primaryLight }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {!onboardingComplete ? (
        <Stack.Screen name="(onboarding)" />
      ) : (
        <Stack.Screen name="(tabs)" />
      )}
    </Stack>
  );
}
