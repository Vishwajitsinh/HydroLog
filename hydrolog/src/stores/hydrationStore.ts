import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type LogEntry = { id: string; ml: number; timestamp: number };

type HydrationState = {
  name: string;
  weightKg: number | null;
  dailyGoalMl: number;
  todayLogs: LogEntry[];
  history: Record<string, number>; // YYYY-MM-DD → total ml
  onboardingComplete: boolean;
  streakCount: number;
  lastGoalDate: string | null; // YYYY-MM-DD of last day goal was met
  currentDate: string | null;  // YYYY-MM-DD when store was last active

  setProfile: (name: string, weightKg: number) => void;
  logWater: (ml: number) => void;
  removeLastLog: () => void;
  checkAndResetDay: () => void;
  completeOnboarding: () => void;
  setGoal: (ml: number) => void;
};

function today() {
  return new Date().toISOString().split('T')[0];
}

function yesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

export const useHydrationStore = create<HydrationState>()(
  persist(
    (set, get) => ({
      name: '',
      weightKg: null,
      dailyGoalMl: 2450,
      todayLogs: [],
      history: {},
      onboardingComplete: false,
      streakCount: 0,
      lastGoalDate: null,
      currentDate: null,

      setProfile: (name, weightKg) => {
        const dailyGoalMl = Math.round(weightKg * 35);
        set({ name, weightKg, dailyGoalMl });
      },

      logWater: (ml) => {
        const entry: LogEntry = { id: Date.now().toString(), ml, timestamp: Date.now() };
        const state = get();
        const todayStr = today();
        const newLogs = [...state.todayLogs, entry];
        const newTotal = newLogs.reduce((s, l) => s + l.ml, 0);

        let { streakCount, lastGoalDate } = state;
        const goalJustHit = newTotal >= state.dailyGoalMl && (state.todayLogs.reduce((s, l) => s + l.ml, 0) < state.dailyGoalMl);

        if (goalJustHit) {
          if (lastGoalDate === yesterday()) {
            streakCount = streakCount + 1;
          } else if (lastGoalDate !== todayStr) {
            streakCount = 1;
          }
          lastGoalDate = todayStr;
        }

        set({ todayLogs: newLogs, streakCount, lastGoalDate, currentDate: todayStr });
      },

      removeLastLog: () => {
        const state = get();
        if (state.todayLogs.length === 0) return;
        const newLogs = state.todayLogs.slice(0, -1);
        const newTotal = newLogs.reduce((s, l) => s + l.ml, 0);
        const oldTotal = state.todayLogs.reduce((s, l) => s + l.ml, 0);

        let { streakCount, lastGoalDate } = state;
        const goalLost = oldTotal >= state.dailyGoalMl && newTotal < state.dailyGoalMl;
        if (goalLost && lastGoalDate === today()) {
          lastGoalDate = null;
          streakCount = Math.max(0, streakCount - 1);
        }

        set({ todayLogs: newLogs, streakCount, lastGoalDate });
      },

      checkAndResetDay: () => {
        const state = get();
        const todayStr = today();
        if (state.currentDate && state.currentDate !== todayStr) {
          const total = state.todayLogs.reduce((s, l) => s + l.ml, 0);
          set({
            history: { ...state.history, [state.currentDate]: total },
            todayLogs: [],
            currentDate: todayStr,
          });
        } else if (!state.currentDate) {
          set({ currentDate: todayStr });
        }
      },

      completeOnboarding: () => set({ onboardingComplete: true }),
      setGoal: (ml) => set({ dailyGoalMl: ml }),
    }),
    {
      name: 'hydrolog-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

export const useTodayTotalMl = () =>
  useHydrationStore((s) => s.todayLogs.reduce((sum, l) => sum + l.ml, 0));

export const useGoalProgress = () => {
  const total = useTodayTotalMl();
  const goal = useHydrationStore((s) => s.dailyGoalMl);
  return goal > 0 ? Math.min(total / goal, 1) : 0;
};

export const useGoalHit = () => {
  const total = useTodayTotalMl();
  const goal = useHydrationStore((s) => s.dailyGoalMl);
  return total >= goal;
};
