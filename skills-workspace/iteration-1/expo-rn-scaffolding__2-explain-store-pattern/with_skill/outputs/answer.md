# The Right Way to Structure State in Zustand: Derive, Don't Duplicate

## The Problem With Your Current Approach

You're storing both `todayLogs` (array) and `todayTotal` (number). This creates a **synchronization problem**:

```typescript
// ❌ WRONG — Two sources of truth
type BadState = {
  todayLogs: LogEntry[];    // Array of individual entries
  todayTotal: number;       // Cached total — can drift!
  
  logWater: (ml: number) => void;
  // ... action that updates todayLogs
  // ... but what if you forget to update todayTotal?
}
```

Every time you add, remove, or edit a log, you have to remember to update **two pieces of state**. If you miss one update, `todayTotal` and the actual sum of `todayLogs` diverge. This is a classic bug that gets worse over time.

## The Principle: Single Source of Truth + Derived Values

Store only the **raw data** (`todayLogs` array). Compute everything else on-demand.

```
┌─────────────────────────────────────────────────────┐
│ Stored (in AsyncStorage)                             │
├─────────────────────────────────────────────────────┤
│ todayLogs: LogEntry[]                               │
│ (the only source of truth for today's intake)       │
└─────────────────────────────────────────────────────┘
              ↓
┌─────────────────────────────────────────────────────┐
│ Derived (computed on-the-fly in selectors)          │
├─────────────────────────────────────────────────────┤
│ todayTotal = sum(todayLogs)                         │
│ goalProgress = todayTotal / dailyGoal               │
│ lastEntryTime = max(todayLogs.timestamp)            │
└─────────────────────────────────────────────────────┘
```

When you update `todayLogs`, all derived values automatically recompute. One action, one point of synchronization.

## The Right Pattern: Store + Selectors

Here's the correct setup from the expo-rn-scaffolding skill:

### 1. The Store (Single Source of Truth)

```typescript
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

type LogEntry = { id: string; ml: number; timestamp: number };

type HydrationState = {
  // Stored data only
  todayLogs: LogEntry[];
  dailyGoalMl: number;
  
  // Actions
  logWater: (ml: number) => void;
  removeLog: (id: string) => void;
  resetDay: () => void;
};

export const useHydrationStore = create<HydrationState>()(
  persist(
    (set, get) => ({
      todayLogs: [],
      dailyGoalMl: 2000,

      logWater: (ml) => {
        const entry = { 
          id: Date.now().toString(), 
          ml, 
          timestamp: Date.now() 
        };
        set((s) => ({ todayLogs: [...s.todayLogs, entry] }));
      },

      removeLog: (id) =>
        set((s) => ({ todayLogs: s.todayLogs.filter((l) => l.id !== id) })),

      resetDay: () => {
        set((s) => ({ todayLogs: [] }));
      },
    }),
    {
      name: 'hydrolog-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
```

**Key point:** `logWater` updates *only* `todayLogs`. No manual total calculation needed.

### 2. Selectors (Derived Values)

Create custom hooks that derive computed values from stored data:

```typescript
// ✅ Derive the total — never store it
export const useTodayTotal = () =>
  useHydrationStore((s) => s.todayLogs.reduce((sum, l) => sum + l.ml, 0));

// ✅ Derive progress toward goal
export const useGoalProgress = () => {
  const total = useTodayTotal();
  const goal = useHydrationStore((s) => s.dailyGoalMl);
  return Math.min(total / goal, 1);  // 0.0 to 1.0
};

// ✅ Derive the last entry time (for UI like "logged 2 min ago")
export const useLastLogTime = () =>
  useHydrationStore((s) => {
    if (s.todayLogs.length === 0) return null;
    return s.todayLogs[s.todayLogs.length - 1].timestamp;
  });

// ✅ Derive entry count
export const useTodayLogCount = () =>
  useHydrationStore((s) => s.todayLogs.length);
```

### 3. Use Selectors in Components

```typescript
import { useTodayTotal, useGoalProgress } from '@/src/stores/hydrationStore';

export default function HomeScreen() {
  const total = useTodayTotal();        // Always in sync with logs
  const progress = useGoalProgress();   // Always in sync with total

  return (
    <View>
      <Text>{total} ml</Text>
      <ProgressBar value={progress} />
    </View>
  );
}
```

When `logWater` is called:
1. `todayLogs` updates
2. Components using `useTodayTotal()` re-render automatically
3. Components using `useGoalProgress()` re-render automatically
4. No manual sync needed — Zustand handles subscription

## Why This Works Better

| Problem | Your Current Approach | Derived Selector Approach |
|---------|----------------------|-------------------------|
| Keeping total in sync | Manual updates → drift | Computed from source → always sync |
| Code complexity | More logic in actions | Logic in selectors → reusable |
| Testing | Test store + total separately | Test source data only |
| Performance | Unnecessary state updates | Zustand optimizes subscriptions |
| Maintenance | Easy to miss updates | Single place to derive |

## Real-World Example: Add, Remove, and Totals

```typescript
// User flow: tap "+500ml" → remove yesterday's entry → check total

// Action 1: Add water
store.logWater(500);
// Internal: todayLogs = [..., { id: "123", ml: 500, timestamp: now }]

// Action 2: Remove an entry
store.removeLog("old-id");
// Internal: todayLogs = filtered array without old-id

// Derived (no action needed):
const total = useTodayTotal();  // Recalculated from todayLogs
// Result: if you added 500 and removed 300, total is 200 ✅
// No separate "todayTotal" field to update — it's computed from the source.
```

## When Derived Values Make Sense

Use selectors (derived) for:
- **Totals, sums, counts** — `useTodayTotal()`, `useLogCount()`
- **Progress, percentages** — `useGoalProgress()`, `useHydrationPercent()`
- **Formatted strings** — `useFormattedDate()`, `useDisplayTime()`
- **Filtered subsets** — `useLogsAfterTime()`, `usePremiumFeatures()`
- **Computed flags** — `useIsPremium()`, `useShouldShowPaywall()`

Use stored state for:
- **Raw data** — arrays, objects, primitives that come from user input
- **Feature flags** — onboarding completion, unit preference (ml vs oz)
- **Timestamps** — dates that don't change after creation
- **User profile** — name, weight, goal

## The Benefit for a Solo Founder

You have limited time. Derived selectors mean:
- **Fewer bugs** from unsync'd state
- **Easier refactoring** (change the log structure, derive logic auto-updates)
- **Clearer code** (a component asking for "total" knows it's always computed)
- **Better onboarding** (when you hire help, the pattern is obvious)

## Next Steps

1. **Refactor your store** to keep only `todayLogs` (no `todayTotal`)
2. **Create a `useTodayTotal()` selector** (one line: `reduce` over `todayLogs`)
3. **Update all components** that read `todayTotal` to use the selector instead
4. **Delete any action** that manually updates a total

That's it. Your store is now bulletproof against drift.
