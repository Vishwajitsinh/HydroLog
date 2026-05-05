# Scaffolding HydroLog from Scratch: A Complete Beginner Guide

You're at the starting line. You've got Node installed, and you want a running water tracker with three tabs, persistent state, and a weight-based onboarding. Let's build it step by step.

## Why These Choices?

Before we dive in, here's the philosophy:

- **Expo** (not bare React Native): Easier to build, test on your phone, and deploy without needing a Mac.
- **Expo Router** (file-based navigation): Each file in the `app/` folder becomes a screen. Simpler than manually registering routes.
- **Zustand** (state management): Tiny, zero-boilerplate store. You don't need Redux for a water tracker.
- **AsyncStorage** (persistence): Built-in local storage for React Native. Your water logs survive app restarts.

---

## Part 1: Create the Project

Open your terminal and run:

```bash
npx create-expo-app@latest hydrolog --template tabs
cd hydrolog
```

This command:
- Creates a new folder called `hydrolog` with an Expo project inside
- Uses the `tabs` template, which pre-wires Expo Router with a three-tab layout
- Installs all the base dependencies

After it finishes, you should see a folder structure like:
```
hydrolog/
├── app/
│   ├── (tabs)/
│   │   ├── _layout.tsx
│   │   ├── index.tsx
│   │   ├── explore.tsx
│   │   └── ...
├── package.json
├── tsconfig.json
└── ...
```

**Check your Expo version:**

Open `package.json` and look for the line with `expo`. It should say `51` or higher. If it's older, run:

```bash
npx expo install expo@latest
```

---

## Part 2: Install Dependencies

We need three packages:

```bash
npx expo install zustand @react-native-async-storage/async-storage expo-haptics
```

**Important:** Use `npx expo install` (not `npm install`) because Expo picks versions that are guaranteed to work together.

What you're installing:
- **zustand**: A tiny state management library (1KB).
- **@react-native-async-storage/async-storage**: Local storage for React Native (survives app restarts).
- **expo-haptics**: Makes vibrations when the user logs water (polish, not required).

---

## Part 3: Set Up Your Folder Structure

First, create a `src` folder at the root of the project. This will hold your code:

```bash
mkdir src
mkdir src/stores
```

Now your project looks like:
```
hydrolog/
├── app/                    # Expo Router screens
├── src/                    # Your custom code
│   └── stores/             # Zustand stores
├── package.json
└── ...
```

---

## Part 4: Create the Zustand Store

The store holds all the app's state: user profile, water logs, and settings. It automatically saves to AsyncStorage.

Create the file **`src/stores/hydrationStore.ts`** with this code:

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
        // 35ml per kg is the rule for HydroLog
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

**What this does:**

- `setProfile(name, weightKg)`: User enters their weight. The goal is calculated as `weight * 35` ml.
- `logWater(ml)`: Adds a water log entry with a timestamp.
- `useTodayTotalMl()`: A helper that computes the total ml logged today (no extra storage needed).
- `useGoalProgress()`: Returns 0–1 (0% to 100%) of the daily goal.
- `persist`: Automatically saves everything to AsyncStorage. On app restart, the data is restored.

---

## Part 5: Set Up the Root Navigation Layout

Now we need to tell the app: "If the user hasn't completed onboarding, show onboarding screens. Otherwise, show the tabs."

Replace **`app/_layout.tsx`** with:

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
    </Stack>
  );
}
```

**What this does:**

- It checks if `onboardingComplete` is true.
- If false, it shows the `(onboarding)` group of screens.
- If true, it shows the `(tabs)` group (the main app).

---

## Part 6: Create the Onboarding Screens

First, rename the `app/(tabs)/` folder to match Expo's structure, then create the onboarding group.

Create the folder **`app/(onboarding)/`** and add these files:

### `app/(onboarding)/_layout.tsx`

This is the container for all onboarding screens (they stack on top of each other):

```typescript
import { Stack } from 'expo-router';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animationEnabled: true,
      }}
    />
  );
}
```

### `app/(onboarding)/welcome.tsx`

The first screen the user sees:

```typescript
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to HydroLog</Text>
      <Text style={styles.subtitle}>Track your water intake effortlessly</Text>
      <TouchableOpacity
        style={styles.button}
        onPress={() => router.push('/(onboarding)/name')}
      >
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 30,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
```

### `app/(onboarding)/name.tsx`

Asks for the user's name:

```typescript
import { StyleSheet, Text, View, TouchableOpacity, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function NameScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const setProfileName = useHydrationStore((s) => s.setProfile);

  const handleNext = () => {
    if (name.trim()) {
      router.push('/(onboarding)/weight');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>What's your name?</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter your name"
        value={name}
        onChangeText={setName}
        placeholderTextColor="#999"
      />
      <TouchableOpacity
        style={[styles.button, !name.trim() && styles.buttonDisabled]}
        onPress={handleNext}
        disabled={!name.trim()}
      >
        <Text style={styles.buttonText}>Next</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#ddd',
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 8,
    marginBottom: 20,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
```

### `app/(onboarding)/weight.tsx`

This is the key screen: the user enters their weight, and the daily goal is calculated:

```typescript
import { StyleSheet, Text, View, TouchableOpacity, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function WeightScreen() {
  const router = useRouter();
  const [weight, setWeight] = useState('');
  const { setProfile, completeOnboarding } = useHydrationStore((s) => ({
    setProfile: s.setProfile,
    completeOnboarding: s.completeOnboarding,
  }));

  const name = useHydrationStore((s) => s.name);

  const handleComplete = () => {
    const weightKg = parseFloat(weight);
    if (weightKg > 0) {
      setProfile(name, weightKg);
      completeOnboarding();
      router.replace('/(tabs)');
    }
  };

  const dailyGoal = weight ? Math.round(parseFloat(weight) * 35) : 0;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>What's your weight?</Text>
      <Text style={styles.subtitle}>We'll use this to calculate your daily goal</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter weight in kg"
        value={weight}
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        placeholderTextColor="#999"
      />

      {dailyGoal > 0 && (
        <View style={styles.goalBox}>
          <Text style={styles.goalText}>Your daily goal:</Text>
          <Text style={styles.goalValue}>{dailyGoal} ml</Text>
          <Text style={styles.goalSubtext}>(35ml per kg of body weight)</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.button, !weight && styles.buttonDisabled]}
        onPress={handleComplete}
        disabled={!weight}
      >
        <Text style={styles.buttonText}>Complete Setup</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#ddd',
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 8,
    marginBottom: 20,
    fontSize: 16,
  },
  goalBox: {
    backgroundColor: '#e8f4f8',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    width: '100%',
  },
  goalText: {
    fontSize: 14,
    color: '#666',
  },
  goalValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
    marginVertical: 5,
  },
  goalSubtext: {
    fontSize: 12,
    color: '#999',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
```

---

## Part 7: Set Up the Three Tabs

Now, update **`app/(tabs)/_layout.tsx`** to define your three tabs:

```typescript
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#007AFF',
        headerShown: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <Ionicons name="home" size={24} color={color} />,
          headerTitle: 'HydroLog',
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarIcon: ({ color }) => <Ionicons name="stats-chart" size={24} color={color} />,
          headerTitle: 'Progress',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color }) => <Ionicons name="settings" size={24} color={color} />,
          headerTitle: 'Settings',
        }}
      />
    </Tabs>
  );
}
```

### Replace `app/(tabs)/index.tsx` (Home Tab)

This is where users log water:

```typescript
import { StyleSheet, Text, View, TouchableOpacity, ScrollView } from 'react-native';
import { useHydrationStore, useTodayTotalMl, useGoalProgress } from '@/src/stores/hydrationStore';

export default function HomeScreen() {
  const { logWater, name } = useHydrationStore((s) => ({
    logWater: s.logWater,
    name: s.name,
  }));
  const todayMl = useTodayTotalMl();
  const progress = useGoalProgress();

  const handleLog = (ml: number) => {
    logWater(ml);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.greeting}>Hi, {name || 'Friend'}!</Text>

      {/* Progress ring */}
      <View style={styles.progressContainer}>
        <View style={styles.progressCircle}>
          <Text style={styles.progressText}>{Math.round(progress * 100)}%</Text>
        </View>
        <Text style={styles.progressLabel}>{todayMl} ml logged today</Text>
      </View>

      {/* Quick log buttons */}
      <Text style={styles.sectionTitle}>Log Water</Text>
      <View style={styles.buttonGrid}>
        <TouchableOpacity
          style={styles.logButton}
          onPress={() => handleLog(250)}
        >
          <Text style={styles.logButtonText}>250ml</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.logButton}
          onPress={() => handleLog(500)}
        >
          <Text style={styles.logButtonText}>500ml</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.logButton}
          onPress={() => handleLog(750)}
        >
          <Text style={styles.logButtonText}>750ml</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    backgroundColor: '#f5f5f5',
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  progressCircle: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  progressText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
  },
  progressLabel: {
    fontSize: 14,
    color: '#666',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  buttonGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  logButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  logButtonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
```

### Create `app/(tabs)/progress.tsx` (Progress Tab)

A placeholder for now:

```typescript
import { StyleSheet, Text, View } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function ProgressScreen() {
  const { history } = useHydrationStore((s) => ({
    history: s.history,
  }));

  const entries = Object.entries(history).slice(-7); // Last 7 days

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Last 7 Days</Text>
      {entries.length === 0 ? (
        <Text style={styles.emptyText}>No history yet. Start logging!</Text>
      ) : (
        entries.map(([date, ml]) => (
          <View key={date} style={styles.historyRow}>
            <Text style={styles.date}>{date}</Text>
            <Text style={styles.amount}>{ml}ml</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
  },
  date: {
    fontSize: 14,
    color: '#666',
  },
  amount: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
  },
});
```

### Create `app/(tabs)/settings.tsx` (Settings Tab)

A placeholder for settings:

```typescript
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export default function SettingsScreen() {
  const { name, weightKg, dailyGoalMl } = useHydrationStore((s) => ({
    name: s.name,
    weightKg: s.weightKg,
    dailyGoalMl: s.dailyGoalMl,
  }));

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Settings</Text>

      <View style={styles.section}>
        <Text style={styles.label}>Name</Text>
        <Text style={styles.value}>{name}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Weight</Text>
        <Text style={styles.value}>{weightKg} kg</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Daily Goal</Text>
        <Text style={styles.value}>{dailyGoalMl} ml</Text>
      </View>

      <TouchableOpacity style={styles.button}>
        <Text style={styles.buttonText}>Edit Profile</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  section: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
    marginBottom: 15,
  },
  label: {
    fontSize: 12,
    color: '#999',
    marginBottom: 5,
  },
  value: {
    fontSize: 16,
    fontWeight: '500',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
```

---

## Part 8: Optional — TypeScript Path Aliases

This makes imports cleaner. Open **`tsconfig.json`** and add:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": { "@/*": ["./*"] }
  }
}
```

Now you can write:
```typescript
import { useHydrationStore } from '@/src/stores/hydrationStore';
```

Instead of:
```typescript
import { useHydrationStore } from '../../../src/stores/hydrationStore';
```

---

## Part 9: Run Your App

Now, start the development server:

```bash
npx expo start
```

You'll see:
```
Starting Expo server...

Expo Go supports scanning QR codes.
Press 'i' to open iOS Simulator
Press 'a' to open Android Emulator
Press 'w' to open in web browser
Press 'r' to reload
Press 'q' to quit
```

Try:
- `i` to open iOS Simulator (Mac only)
- `a` to open Android Emulator
- Scan the QR code with Expo Go on your phone

You should see the **Welcome** screen. Tap "Get Started" and walk through onboarding. When you enter your weight (e.g., 70), you'll see:
- Daily goal calculated as 70 × 35 = 2,450 ml
- Tapping "Complete Setup" takes you to the Home tab

The three tabs should appear at the bottom: **Home**, **Progress**, **Settings**.

---

## What Just Happened

You now have:

1. **A working Expo app** with three tabs and Expo Router navigation
2. **Zustand state management** with AsyncStorage persistence (data survives app restarts)
3. **An onboarding flow** that captures name and weight, computes the daily ml goal (35ml per kg), and marks onboarding as complete
4. **Three functional tabs**:
   - Home: Log water in quick 250/500/750ml taps, see progress toward today's goal
   - Progress: View the last 7 days of history
   - Settings: Display user profile
5. **All data persists** when you close and reopen the app

---

## Common Issues & Fixes

### "Module not found: zustand/middleware"
Your Zustand version is too old. Run:
```bash
npm i zustand@latest
```

### "Onboarding shows every time I restart"
The store isn't rehydrated from AsyncStorage yet when the root layout checks `onboardingComplete`. Quick fix: Keep your app open 1-2 seconds after startup before the layout reads the store. A proper fix uses a splash screen until rehydration is complete.

### "White screen after completing onboarding"
Make sure `app/(tabs)/index.tsx` exists and exports a default component. Check that tabs are named exactly: `index.tsx`, `progress.tsx`, `settings.tsx`.

### AsyncStorage warnings in iOS Simulator
These are normal on first launch. They go away once data is written.

---

## What's Next

Now you have a solid foundation. You can:

1. **Refine the UI** — Replace hardcoded colors with a theme system, improve icons and spacing
2. **Add water log history** — Show which logs were added today in the Home tab, allow deletion
3. **Implement the paywall** — Use RevenueCat to gate premium features (custom goal, reminders, etc.)
4. **Add push notifications** — Remind the user to drink water
5. **Connect Supabase** — Sync water logs to the cloud so they're safe and shareable
6. **Add haptics** — Use `expo-haptics` to vibrate when the user logs water (very satisfying)

Your app is now ready for iteration. Every time you change code, save it and press `r` in the terminal to reload.

Good luck building HydroLog!
