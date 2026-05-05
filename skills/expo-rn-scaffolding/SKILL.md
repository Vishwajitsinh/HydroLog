---
name: expo-rn-scaffolding
description: Bootstraps a React Native + Expo (SDK 51+) mobile app with Expo Router file-based navigation, Zustand state management persisted to AsyncStorage, and the project layout used by the HydroLog water-tracker plan. Use this skill whenever the user is starting a new Expo/React Native project, asks to "scaffold" or "set up" an RN app, mentions Expo Router, Zustand, AsyncStorage, or wants the initial folder structure for a mobile app — even if they don't name those tools explicitly. Also use when they're asking how a beginner-friendly RN project should be organized, or when they're stuck on Day 1–2 of the HydroLog 30-day sprint.
---

# expo-rn-scaffolding

This skill helps a solo founder go from zero to a running Expo app in ~30 minutes, with the right defaults baked in so they don't have to make a dozen small decisions.

The HydroLog plan calls for: Expo SDK 51+, Expo Router v3 (file-based navigation), Zustand for state, AsyncStorage for offline persistence, three tabs (Home / Progress / Settings) plus an onboarding stack and a paywall. This skill captures that opinionated setup.

## When this skill kicks in

The user is at Day 1–2 of the build. They've installed Node, maybe `npm install -g expo-cli` or `eas-cli`, and they need a working skeleton. Common phrasings:

- "let's start the HydroLog app"
- "scaffold a new expo project for me"
- "set up the home/progress/settings tabs"
- "where should I put the Zustand store?"

## The why behind the choices

Before writing code, it helps to internalize the choices so the user can make sensible deviations later:

**Expo over bare React Native.** Expo gives OTA updates (EAS Update), cloud builds (EAS Build), simulators without a Mac, and a managed workflow. The downside — limited native modules — doesn't bite for a water tracker. Pick Expo unless you need bluetooth, custom HealthKit, or other deep native code.

**Expo Router (file-based) over React Navigation directly.** File-based routing means `app/(tabs)/index.tsx` IS the home tab. No registering screens in a stack navigator. Less boilerplate, and the file tree shows you the app structure at a glance. v3+ supports tab + stack groups via parentheses.

**Zustand over Redux/Context.** For an app this size, Redux is overkill. Context re-renders the whole tree. Zustand is a 1KB hook with no providers, no reducers, and built-in middleware for persistence. You write `useHydrationStore((s) => s.todayMl)` and that component re-renders when `todayMl` changes — nothing else does.

**AsyncStorage for persistence.** It's the standard key-value store for RN. Zustand has a `persist` middleware that wraps it transparently. Logs survive app restarts even when offline — Supabase sync happens later when connectivity returns.

## Step-by-step setup

### 1. Create the project

Run this exact command — `--template tabs` gives you Expo Router with a tab layout pre-wired:

```bash
npx create-expo-app@latest hydrolog --template tabs
cd hydrolog
```

Confirm SDK 51+ in `package.json`. If it's older, run `npx expo install expo@latest` and let it bump dependencies.

### 2. Install the core dependencies

```bash
npx expo install zustand @react-native-async-storage/async-storage
npx expo install expo-haptics  # one-tap log feels much better with haptic feedback
```

`npx expo install` (not `npm install`) is important — it picks versions known-compatible with your Expo SDK.

### 3. Set up the project structure

The HydroLog app has three tabs, an onboarding stack, and a paywall. Lay out the `app/` directory like this:

```
app/
├── _layout.tsx              # Root stack: decides onboarding vs main app
├── (onboarding)/
│   ├── _layout.tsx          # Stack for onboarding screens
│   ├── welcome.tsx
│   ├── name.tsx
│   ├── weight.tsx
│   ├── notifications.tsx
│   └── paywall.tsx          # Soft paywall, can skip
├── (tabs)/
│   ├── _layout.tsx          # Tabs: Home, Progress, Settings
│   ├── index.tsx            # Home — log screen (Tab 1)
│   ├── progress.tsx         # Tab 2
│   └── settings.tsx         # Tab 3
└── modal/
    └── paywall.tsx          # Hard paywall when accessing premium features
```

Folders wrapped in `()` are "groups" — they don't add to the URL but let you share a layout. This is how Expo Router separates tabs from onboarding without nesting them under a path segment.

### 4. Create the Zustand store

Put state in `src/stores/hydrationStore.ts`. Here's the pattern — adjust amounts and keys for your app:

```typescript
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

type LogEntry = { id: string; ml: number; timestamp: number };

type HydrationState = {
  // User profile
  name: string;
  weightKg: number | null;
  dailyGoalMl: number;
  unitsMl: boolean;  // false = oz

  // Today's logs (cleared at midnight)
  todayLogs: LogEntry[];
  // History — last 30 days, key is YYYY-MM-DD, value is total ml
  history: Record<string, number>;

  // Onboarding state
  onboardingComplete: boolean;

  // Actions
  setProfile: (name: string, weightKg: number) => void;
  logWater: (ml: number) => void;
  removeLog: (id: string) => void;
  resetDay: () => void;
  setUnits: (ml: boolean) => void;
  setGoal: (ml: number) => void;
  completeOnboarding: () => void;
};

export const useHydrationStore = create<HydrationState>()(
  persist(
    (set, get) => ({
      name: '',
      weightKg: null,
      dailyGoalMl: 2000,
      unitsMl: true,
      todayLogs: [],
      history: {},
      onboardingComplete: false,

      setProfile: (name, weightKg) => {
        // 35ml per kg is the rule the HydroLog plan uses
        const dailyGoalMl = Math.round(weightKg * 35);
        set({ name, weightKg, dailyGoalMl });
      },

      logWater: (ml) => {
        const entry = { id: Date.now().toString(), ml, timestamp: Date.now() };
        set((s) => ({ todayLogs: [...s.todayLogs, entry] }));
      },

      removeLog: (id) =>
        set((s) => ({ todayLogs: s.todayLogs.filter((l) => l.id !== id) })),

      resetDay: () => {
        const today = new Date().toISOString().split('T')[0];
        const total = get().todayLogs.reduce((sum, l) => sum + l.ml, 0);
        set((s) => ({
          history: { ...s.history, [today]: total },
          todayLogs: [],
        }));
      },

      setUnits: (ml) => set({ unitsMl: ml }),
      setGoal: (ml) => set({ dailyGoalMl: ml }),
      completeOnboarding: () => set({ onboardingComplete: true }),
    }),
    {
      name: 'hydrolog-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

// Helper selectors — derive instead of storing
export const useTodayTotalMl = () =>
  useHydrationStore((s) => s.todayLogs.reduce((sum, l) => sum + l.ml, 0));

export const useGoalProgress = () => {
  const total = useTodayTotalMl();
  const goal = useHydrationStore((s) => s.dailyGoalMl);
  return Math.min(total / goal, 1);
};
```

Two things to call out:

- The `persist` middleware automatically saves the whole store to AsyncStorage on every change. You don't write any save/load code.
- Selectors like `useTodayTotalMl` are derived — don't store totals, compute them. This avoids drift between `todayLogs` and `todayTotal`.

### 5. Wire up the root layout

`app/_layout.tsx` decides whether to show onboarding or the main tabs:

```typescript
import { Stack } from 'expo-router';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function RootLayout() {
  const onboardingComplete = useHydrationStore((s) => s.onboardingComplete);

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

### 6. TypeScript paths (optional but worth it)

In `tsconfig.json`, add:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": { "@/*": ["./*"] }
  }
}
```

Now you can write `import { useHydrationStore } from '@/src/stores/hydrationStore'` from anywhere instead of `../../../src/stores/hydrationStore`.

### 7. Run it

```bash
npx expo start
```

Press `i` for iOS simulator, `a` for Android emulator, or scan the QR code with Expo Go on your phone. You should see the default tabs screen — that's the starting point.

## Common gotchas

**"Module not found: zustand/middleware"** — Older Zustand versions exported things differently. Make sure `package.json` shows `zustand` ≥ 4.4. If not: `npm i zustand@latest`.

**Onboarding loops back on app restart** — The persist middleware needs to rehydrate before the layout reads `onboardingComplete`. Add a hydration gate or a splash-screen wait. Quick fix: keep the splash screen visible until `useHydrationStore.persist.hasHydrated()` returns true.

**AsyncStorage warnings on iOS Simulator** — Expected on first launch. They go away once data is written.

**Tab icons don't show** — `(tabs)/_layout.tsx` needs `<Tabs.Screen name="..." options={{ tabBarIcon: ... }} />` for each tab. The default template uses `@expo/vector-icons` for icons.

## What "done" looks like for this step

You should be able to:

- `npx expo start` boots without errors
- Three tabs (Home, Progress, Settings) appear at the bottom
- Setting `name` in the store and reloading the app shows the persisted name
- The folder `src/stores/hydrationStore.ts` exists and exports `useHydrationStore`

That's the platform for everything else — notifications, animations, paywall, Supabase sync — to build on top of.
