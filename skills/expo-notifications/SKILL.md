---
name: expo-notifications
description: Implements local push notifications in an Expo/React Native app — permission flow at the right moment, scheduling 2-hour reminders that auto-cancel when the daily goal is met, morning/evening fixed-time notifications, timezone-safe scheduling, and message personalization with the user's name. Use whenever the user is adding push notifications to a habit/health app, mentions reminders, scheduling, expo-notifications, OneSignal, or specifically the HydroLog 2-hour reminder logic. Trigger on phrases like "remind me", "send a notification", "ping the user", "smart reminders", or "morning kickstart".
---

# expo-notifications

The HydroLog plan calls for *smart* reminders — every two hours, but only if the user hasn't hit their goal, and never in the middle of the night. Plus a morning kickstart at 7am, an evening check-in at 8pm, a celebration when the goal is hit, and a winback after 3 days of no opens. This skill captures how to schedule all of those reliably across iOS and Android.

We use **local notifications** (scheduled on-device with `expo-notifications`) for time-based reminders. Local notifications work offline and don't require a server. Server-sent notifications (via OneSignal or FCM) are only needed for cross-device events like winbacks — those come later.

## When this skill kicks in

- "set up reminders"
- "schedule a 2-hour notification"
- "ask for notification permission"
- "the reminder fires even after I hit my goal — fix it"
- "make the morning ping happen at 7am local time"
- "smart reminders" / "personalized reminders"

## The mental model that prevents 80% of bugs

There is no "cancel a notification in flight" API. You can only schedule new ones and cancel pending ones. So the trick is:

> Whenever the user logs water, **cancel all pending reminders and reschedule them**.

This sounds wasteful but it's cheap (≤10 notifications scheduled at a time) and it's the only way to keep behavior consistent. The alternative — trying to predict every state at scheduling time — leads to "I hit my goal but I'm still getting reminders" complaints.

## Step-by-step

### 1. Install and configure

```bash
npx expo install expo-notifications expo-device
```

In `app.json`:

```json
{
  "expo": {
    "notification": {
      "icon": "./assets/notification-icon.png",
      "color": "#3B9EFF"
    },
    "plugins": [
      ["expo-notifications", {
        "icon": "./assets/notification-icon.png",
        "color": "#3B9EFF",
        "sounds": []
      }]
    ],
    "ios": {
      "infoPlist": {
        "UIBackgroundModes": []
      }
    }
  }
}
```

The notification icon must be a transparent white PNG, ≥96×96. Coloured icons get a grey square on Android.

### 2. Permission — at the right moment

The HydroLog onboarding asks for permission AFTER the user has set their goal (Step 3 of onboarding). Don't ask on first launch — every refusal is permanent on iOS and recovers slowly on Android.

```typescript
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

export async function requestNotificationPermission(): Promise<boolean> {
  if (!Device.isDevice) return false;  // Simulator can't receive

  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  if (existing === 'denied') return false;  // Already said no — opening Settings is the only path

  const { status } = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
  return status === 'granted';
}
```

If `status === 'denied'`, your in-app prompt should explain "to enable reminders later, go to Settings → HydroLog → Notifications." Don't keep asking — iOS won't show the system prompt twice.

### 3. Configure how notifications display while the app is in the foreground

Without this, notifications scheduled while the app is open silently disappear:

```typescript
// app/_layout.tsx, before the return
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
```

### 4. The reschedule function — heart of the system

This single function gets called: after onboarding finishes, every time the user logs water, every app foreground, and on any settings change.

```typescript
import * as Notifications from 'expo-notifications';
import { useHydrationStore } from '@/src/stores/hydrationStore';

export async function rescheduleReminders() {
  // Cancel everything pending — clean slate
  await Notifications.cancelAllScheduledNotificationsAsync();

  const state = useHydrationStore.getState();
  const { name, dailyGoalMl, reminderEnabled, reminderHourStart, reminderHourEnd } = state;

  if (!reminderEnabled) return;

  const todayTotal = state.todayLogs.reduce((sum, l) => sum + l.ml, 0);
  const goalMet = todayTotal >= dailyGoalMl;

  // 1. Morning kickstart at 7am, only if it's still before 7am
  await scheduleAtHour(7, 0, {
    title: `Good morning${name ? ` ${name}` : ''}!`,
    body: `Your ${dailyGoalMl}ml goal starts now. Tap to log your first glass ☀️`,
  });

  // 2. Two-hour reminders during waking hours, only if goal not yet met
  if (!goalMet) {
    const now = new Date();
    const hourEnd = reminderHourEnd ?? 21;  // default: stop at 9pm
    const hourStart = Math.max(reminderHourStart ?? 9, now.getHours() + 2);

    for (let h = hourStart; h <= hourEnd; h += 2) {
      const trigger = new Date();
      trigger.setHours(h, 0, 0, 0);
      if (trigger < now) continue;  // skip past hours

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Hey${name ? ` ${name}` : ''}!`,
          body: `Tap to log a glass 💧 (${todayTotal}/${dailyGoalMl}ml so far)`,
        },
        trigger,
      });
    }
  }

  // 3. Evening check-in at 8pm only if goal not met
  if (!goalMet) {
    await scheduleAtHour(20, 0, {
      title: `Almost done${name ? `, ${name}` : ''}!`,
      body: `${dailyGoalMl - todayTotal}ml away from today's goal. You've got this 💪`,
    });
  }
}

async function scheduleAtHour(hour: number, minute: number, content: Notifications.NotificationContentInput) {
  const trigger = new Date();
  trigger.setHours(hour, minute, 0, 0);
  if (trigger < new Date()) trigger.setDate(trigger.getDate() + 1);

  await Notifications.scheduleNotificationAsync({ content, trigger });
}
```

Call sites:

```typescript
// In hydrationStore.ts logWater action, after the state update:
import { rescheduleReminders } from '@/src/lib/reminders';
// ...
logWater: (ml) => {
  set(/* ... */);
  rescheduleReminders();  // fire-and-forget
},

// In app/_layout.tsx, on AppState 'active':
import { AppState } from 'react-native';
useEffect(() => {
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') rescheduleReminders();
  });
  return () => sub.remove();
}, []);
```

### 5. Goal-achieved celebration

When the user crosses the goal threshold for the first time today, fire a celebratory notification *and* stop further reminders:

```typescript
// In logWater, AFTER setting state:
const newTotal = get().todayLogs.reduce((sum, l) => sum + l.ml, 0);
const wasUnder = newTotal - ml < get().dailyGoalMl;
const nowOver = newTotal >= get().dailyGoalMl;
if (wasUnder && nowOver) {
  // Schedule immediately (1 second from now so it doesn't race the UI)
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'BOOM! 🎉',
      body: `${get().name} crushed today's water goal! See you tomorrow.`,
    },
    trigger: { seconds: 1 },
  });
}
```

### 6. Streak milestones

Track streaks in the Zustand store. When a milestone hits (3, 7, 30 days), schedule a notification for the next morning at 8am — gives the user a fresh win to come back to.

### 7. Quiet hours

Never schedule notifications between (say) 22:00 and 07:00 local. The function above handles this with the `hourStart`/`hourEnd` window. Make those configurable in Settings.

## Personalization tips

- Use the user's name. "Hey Sarah" outperforms "Hey there" by a wide margin in open rates.
- Be specific. "300ml to your goal" beats "drink some water."
- Vary copy. iOS suppresses repeated identical notifications.
- Emojis sparingly — 💧, ☀️, 💪 are fine. Don't go overboard.

## Common gotchas

**Notifications don't fire on Android while app is closed** — Some OEMs (Xiaomi, Huawei, OnePlus) aggressively kill background processes. There's no fix; document it in your FAQ.

**iOS Simulator never shows notifications** — Test on a real device or use `xcrun simctl push booted <bundle-id> notification.apns` for manual triggering.

**"Trigger date is in the past" warning** — Your trigger is < now. Check timezone math. Sometimes it's because `setHours(h)` happened with a Date object that already moved forward.

**`cancelAllScheduledNotificationsAsync` doesn't seem to work** — On Android it has a moment of latency. Add a small `await new Promise((r) => setTimeout(r, 100));` after canceling if you immediately reschedule.

**Permissions appear granted but no notification arrives** — Check `getNotificationSettingsAsync()` for the actual settings (some users grant only "scheduled" not "alert"). Also check Do Not Disturb.

**Notification opens the app to the wrong screen** — Use `Notifications.addNotificationResponseReceivedListener` and route based on `data.screen`. For HydroLog, opening from a 2-hour reminder should land on the Home tab with the log button focused.

## Testing tip

For fast iteration, schedule a notification for 5 seconds in the future and watch it fire on a real device. Long-iteration testing with real time triggers is too slow for development.

## What "done" looks like

- Granting permission during onboarding works on a real device
- Logging water re-cancels and re-schedules the queue (verify in `Notifications.getAllScheduledNotificationsAsync()`)
- Hitting the daily goal stops further 2-hour reminders for that day
- 7am and 8pm notifications fire at local time, not UTC
- Force-quitting and reopening the app re-applies reminder state
