# Diagnosing the Onboarding Loop Bug in HydroLog

## The Problem

Your app shows the onboarding flow every time you close and reopen it, even after you've set `onboardingComplete: true` in your Zustand store with AsyncStorage persistence.

## Root Cause: Rehydration Timing Race Condition

The bug is a **timing issue between Zustand's rehydration and your layout evaluation**.

Here's what happens on app startup:

1. **App starts** → React renders `app/_layout.tsx`
2. **Your code calls**: `const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);`
3. **Problem**: At this exact moment, Zustand hasn't finished rehydrating from AsyncStorage yet
4. **Result**: `onboardingComplete` is its initial value (`false`), not the persisted value (`true`)
5. **Layout renders**: `<Stack.Screen name="(onboarding)" />` (wrong!)
6. **Rehydration completes** a few milliseconds later, but the render has already happened
7. **User sees**: Onboarding flow, even though their data is safely in AsyncStorage

This is a classic **hydration timing problem** — Zustand's persist middleware is asynchronous, but your layout reads the store synchronously.

## The Fix

Use Zustand's `persist.hasHydrated()` helper to gate the layout until rehydration is complete. You have two options:

### Option 1: Wait for Hydration (Recommended)

Use a splash screen to block rendering until the store is ready:

```typescript
// app/_layout.tsx
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function RootLayout() {
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);
  const hasHydrated = useHydrationStore.persist.hasHydrated();

  // Don't render until the store is rehydrated from AsyncStorage
  if (!hasHydrated) {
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

**Why this works:**
- `useHydrationStore.persist.hasHydrated()` returns `false` while rehydration is in progress
- You render a blank splash screen (or your app logo) during this brief window
- Once rehydration completes, `hasHydrated()` returns `true`
- The layout re-renders with the **correct** `onboardingComplete` value
- If the user completed onboarding, they skip directly to `(tabs)`

**Duration:** Rehydration is typically < 50ms, so the user sees an instant flash.

### Option 2: Use an Onboarding Gate (Alternative)

If you don't want to show a splash screen, wrap your onboarding in a gate that prevents the layout from switching screens mid-render:

```typescript
// app/_layout.tsx
import { Stack } from 'expo-router';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function RootLayout() {
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);
  const hasHydrated = useHydrationStore.persist.hasHydrated();

  // If not hydrated yet, assume onboarding incomplete to avoid flickering
  // This will re-render as soon as rehydration finishes
  const shouldShowOnboarding = !hasHydrated || !onboardingComplete;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {shouldShowOnboarding ? (
        <Stack.Screen name="(onboarding)" />
      ) : (
        <Stack.Screen name="(tabs)" />
      )}
      <Stack.Screen name="modal/paywall" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
```

**Trade-off:** This is simpler but causes a brief "onboarding flash" before switching to tabs. Most apps prefer Option 1.

## Verifying the Fix

After applying either fix:

1. Complete the onboarding flow (set your name, weight, etc.)
2. Verify the store action is called: `completeOnboarding()` should set `onboardingComplete: true`
3. Close the app completely (swipe it away, don't just background it)
4. Reopen the app
5. You should now see the tabs immediately (or after a brief splash screen)
6. Check AsyncStorage directly to confirm persistence:

```typescript
// Debug check (add temporarily)
import AsyncStorage from '@react-native-async-storage/async-storage';

// In your onboarding completion handler:
completeOnboarding();

// Then check what was saved:
AsyncStorage.getItem('hydrolog-store').then(data => {
  console.log('Persisted store:', JSON.parse(data));
});
```

You should see `"onboardingComplete":true` in the logged object.

## Why This Happens (Deep Dive)

Zustand's `persist` middleware works like this:

```
1. App starts
2. React renders layout (synchronously)
3. Layout reads store (synchronously) → initial value
4. Meanwhile, AsyncStorage.getItem() is called (asynchronously)
5. Data arrives from AsyncStorage
6. Zustand updates the store
7. Store subscribers re-render
8. But layout already rendered with stale data!
```

The fix gates the layout until step 4 completes.

## What NOT to Do

❌ **Don't call `rehydrate()` manually** — Zustand handles this automatically  
❌ **Don't wrap the store in a Context provider** — Defeats the purpose of Zustand's simplicity  
❌ **Don't add delays with `setTimeout`** — Hacky and unreliable  
❌ **Don't try to "await" Zustand rehydration in useEffect** — The layout renders before useEffect runs

## Summary

The fix is simple: **check `hasHydrated()` before rendering the layout**. This ensures AsyncStorage data is loaded before you decide whether to show onboarding or tabs.
