# Bug Diagnosis: Onboarding Loop on App Restart

## The Problem

Your app shows the onboarding flow every time you close and reopen it, even though `onboardingComplete` is being set to `true` in the store. The state *is* persisting to AsyncStorage (Zustand's `persist` middleware writes to it), but the layout reads `onboardingComplete` **before** the store has rehydrated from disk.

## Root Cause: Hydration Timing

When your app restarts:

1. The Zustand store initializes with default values (including `onboardingComplete: false`)
2. Your `app/_layout.tsx` renders immediately and reads `onboardingComplete` — it's still `false`
3. The layout shows the `(onboarding)` screen
4. **In parallel**, the `persist` middleware rehydrates from AsyncStorage — loading the saved `onboardingComplete: true`
5. By then, you're already locked into the onboarding flow

The layout needs to **gate itself** and not render any screens until hydration is complete.

## The Fix

Use Zustand's `useHydrationStore.persist.hasHydrated()` to wait for rehydration before deciding which layout to show.

### Updated `app/_layout.tsx`

```typescript
import { Stack } from 'expo-router';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function RootLayout() {
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const unsubscribe = useHydrationStore.persist.onHydrate((state) => {
      setIsHydrated(true);
    });

    if (useHydrationStore.persist.hasHydrated()) {
      setIsHydrated(true);
    }

    return unsubscribe;
  }, []);

  if (!isHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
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
      <Stack.Screen name="modal/paywall" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
```

### Or Use a Splash Screen (Recommended for Better UX)

If you're using `expo-splash-screen` (already installed in the `create-expo-app --template tabs` preset), use it instead:

```typescript
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { useEffect } from 'react';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);
  const isHydrated = useHydrationStore.persist.hasHydrated();

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync();
    }
  }, [isHydrated]);

  if (!isHydrated) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {!onboardingComplete ? (
        <Stack.Screen name="(onboarding)" />
      ) : (
        <Stack.Screen name="(tabs)" />
      )}
      <Stack.Screen name="modal/paywall" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
```

## Why This Works

- `useHydrationStore.persist.hasHydrated()` checks whether the store has already loaded from AsyncStorage
- `useHydrationStore.persist.onHydrate()` lets you subscribe to the hydration event if it hasn't happened yet
- By returning a loading state (or `null` to show the splash screen) before hydration, you prevent the layout from making routing decisions based on stale default values
- Once hydration is complete, `onboardingComplete` has its actual saved value, and the correct screen (onboarding or tabs) will render

## Testing the Fix

1. Complete onboarding (tap through all screens and call `completeOnboarding()`)
2. Close the app entirely (not just background it)
3. Reopen it — you should now skip directly to the tabs screen
4. Check AsyncStorage in the console (if debugging) to confirm `onboardingComplete: true` was persisted

## Additional Notes

- **Zustand persist API**: The `persist` middleware automatically exposes `hasHydrated()` and `onHydrate()` on the store. No configuration needed.
- **Splash screen**: The `expo-splash-screen` approach is cleaner for production because users see the branded splash while the app initializes, not a spinner.
- **No Redux/Context needed**: This is a core Zustand pattern and requires no provider or wrapper — just the gate in the root layout.
