---
name: rn-analytics-crash
description: Sets up product analytics (PostHog) and crash reporting (Sentry) in a React Native/Expo app — installs the SDKs, defines the events worth tracking (log, paywall_view, subscribe, churn, goal_met), wires Sentry for crash + error capture with PII scrubbing, and links errors to the affected user without leaking personal data. Use whenever the user is adding analytics, mentions PostHog, Sentry, Mixpanel, Amplitude, crash reporting, "track events", "see why users churn", or wants to know if HydroLog is working. Trigger on phrases like "add analytics", "monitor crashes", "see what users do", "funnel", or "GDPR-safe analytics".
---

# rn-analytics-crash

This skill wires up the two observability tools every consumer app needs: **PostHog** for behavioral analytics (which buttons, which funnel steps, which users) and **Sentry** for crash reporting (when it broke, on what device, with what error). Both have generous free tiers, both have first-class React Native SDKs, and both can be configured to scrub PII so you stay GDPR-clean.

The HydroLog plan tracks: `log_water`, `goal_set`, `paywall_view`, `subscribe_started`, `subscribe_completed`, `churn`. That's the core funnel. This skill captures both the wiring and *what events to instrument* so you don't end up with 200 useless events and no insight.

## When this skill kicks in

- "add analytics"
- "set up Sentry"
- "track when users hit the paywall"
- "see why users churn"
- "monitor crashes"
- "what events should I track"

## What to track — the minimum viable analytics

Tracking everything is worse than tracking the right things. The 8 events below answer 90% of HydroLog's strategic questions.

| Event | When fired | Properties | Question it answers |
|-------|-----------|------------|---------------------|
| `app_opened` | App resumes from background or cold-starts | `is_first_open` | DAU, retention curve |
| `onboarding_completed` | User finishes the 5-screen flow | `weight_kg`, `goal_ml` | What % drop off at each step? |
| `water_logged` | User taps glass to log | `ml`, `today_total`, `is_first_today` | Activation: did they log on D1? |
| `goal_met` | User crosses 100% of daily goal | `streak_length`, `time_of_day` | What % of DAU hit goal? |
| `paywall_viewed` | Paywall screen mounts | `source` (`onboarding` / `feature_locked` / `settings`) | Top-of-funnel for paid |
| `subscribe_started` | User taps a plan button | `plan` (`monthly` / `annual` / `lifetime`) | Plan preference |
| `subscribe_completed` | RC entitlement becomes `premium` | `plan`, `trial` | Conversion rate |
| `subscribe_cancelled` | RC sends cancellation event | `was_in_trial`, `days_subscribed` | Churn analysis |

Anything beyond this — track only when you have a hypothesis. "Tap on settings icon" never made anyone money.

## Step-by-step

### 1. Install SDKs

```bash
npx expo install posthog-react-native @sentry/react-native
```

### 2. PostHog setup

Create a free account at posthog.com (cloud or self-host). Grab the project API key. Add to `.env`:

```
EXPO_PUBLIC_POSTHOG_KEY=phc_xxxxxxxxxxxx
EXPO_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
```

`src/lib/analytics.ts`:

```typescript
import PostHog from 'posthog-react-native';

let _ph: PostHog | null = null;

export async function initAnalytics() {
  _ph = new PostHog(process.env.EXPO_PUBLIC_POSTHOG_KEY!, {
    host: process.env.EXPO_PUBLIC_POSTHOG_HOST!,
    captureAppLifecycleEvents: true,
    enableSessionReplay: false,  // privacy-conscious — turn on later if needed
  });
  await _ph.ready();
}

export function track(event: string, properties?: Record<string, any>) {
  // Strip any keys that look like PII before sending
  const safe = scrubPII(properties);
  _ph?.capture(event, safe);
}

export function identify(userId: string, traits?: Record<string, any>) {
  _ph?.identify(userId, scrubPII(traits));
}

export function reset() {
  _ph?.reset();  // call on sign-out
}

function scrubPII(obj?: Record<string, any>): Record<string, any> | undefined {
  if (!obj) return obj;
  const PII_KEYS = ['email', 'name', 'phone', 'address'];
  const cleaned = { ...obj };
  for (const k of PII_KEYS) delete cleaned[k];
  return cleaned;
}
```

The `scrubPII` step is your safety net. Even if a teammate accidentally adds `email` to an event call, it gets stripped before sending. Layer the defense.

Initialize once at app boot:

```typescript
// app/_layout.tsx
import { useEffect } from 'react';
import { initAnalytics } from '@/src/lib/analytics';

export default function RootLayout() {
  useEffect(() => {
    initAnalytics();
  }, []);
  // ...
}
```

After the user signs in, call `identify(supabaseUserId)` so events from before sign-in stitch to the same person.

### 3. Tracking calls — at the source

Put `track()` calls right next to the action they describe:

```typescript
// hydrationStore.ts — water logged
logWater: (ml) => {
  const todayLogs = [...get().todayLogs, makeEntry(ml)];
  const todayTotal = todayLogs.reduce((s, l) => s + l.ml, 0);
  const isFirstToday = get().todayLogs.length === 0;
  set({ todayLogs });

  track('water_logged', {
    ml,
    today_total: todayTotal,
    is_first_today: isFirstToday,
  });

  // goal_met
  if (todayTotal >= get().dailyGoalMl && (todayTotal - ml) < get().dailyGoalMl) {
    track('goal_met', {
      streak_length: get().streakLength,
      time_of_day: new Date().getHours(),
    });
  }
},
```

```typescript
// PaywallScreen.tsx
useEffect(() => {
  track('paywall_viewed', { source: 'feature_locked' });
}, []);

const handlePurchase = async (pkg) => {
  track('subscribe_started', { plan: pkg.identifier });
  const { customerInfo } = await Purchases.purchasePackage(pkg);
  if (customerInfo.entitlements.active.premium) {
    track('subscribe_completed', { plan: pkg.identifier, trial: pkg.product.introPrice !== null });
  }
};
```

### 4. Sentry setup

Create a free Sentry account, add an Expo project, copy the DSN.

```typescript
// app/_layout.tsx, near the top
import * as Sentry from '@sentry/react-native';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN!,
  enableNative: true,
  tracesSampleRate: 0.1,  // 10% of transactions for performance — adjust later
  environment: __DEV__ ? 'development' : 'production',
  beforeSend: (event) => {
    // Strip PII from breadcrumbs and exception messages
    return scrubSentryEvent(event);
  },
});
```

```typescript
function scrubSentryEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent | null {
  // Drop user email/name from event
  if (event.user) {
    event.user = { id: event.user.id };  // keep only ID
  }
  // Optionally redact request data, breadcrumb messages, etc.
  return event;
}
```

After sign-in, link the user without leaking PII:

```typescript
import * as Sentry from '@sentry/react-native';
Sentry.setUser({ id: supabaseUserId });  // no email!
```

### 5. Wrap the root with the error boundary

```typescript
// app/_layout.tsx
export default Sentry.wrap(RootLayout);
```

This captures unhandled component errors and sends them with full stack traces and the React component tree.

### 6. Manual error capture for non-fatals

When you catch an error you want to *survive* but still know about:

```typescript
try {
  await supabase.from('water_logs').insert(rows);
} catch (e) {
  Sentry.captureException(e, { tags: { feature: 'log_sync' } });
  // Keep the local log; we'll retry next time
}
```

Tags let you filter in Sentry's UI ("show me all errors in `log_sync`").

### 7. Connect Sentry sourcemaps for symbolicated stacks

Without sourcemaps, your error stack traces look like `bundle.js:1:38743`. With them, you see the actual line of code.

Add to `eas.json`:

```json
{
  "build": {
    "production": {
      "env": {
        "SENTRY_AUTH_TOKEN": "your-sentry-token"
      }
    }
  }
}
```

And wire the Sentry CLI hook in your build (Expo's `@sentry/react-native` plugin handles this automatically when SDK 49+).

## Questions to answer in PostHog (week 1 dashboards)

Set up these views once and check them every few days:

- **Onboarding funnel:** `app_opened` (first) → name → weight → notifications → paywall → home. Where do users drop?
- **Activation rate:** % of new users with `water_logged` count > 0 on Day 1 AND Day 2. The HydroLog plan calls this out as a 30-day retention predictor.
- **Goal completion rate:** of DAU, what % fired `goal_met` today? Target: >35%.
- **Paywall conversion:** `subscribe_completed` ÷ `paywall_viewed`. Industry benchmark for health: 5–12%.
- **Cohort retention:** install date → return on Day 7. Target: 40%.

## GDPR / privacy

For EU users, you need:

- **Consent for analytics** — display a one-time consent prompt after onboarding for EU IPs. PostHog has an `optIn()` / `optOut()` API.
- **Data deletion** — when a user deletes their HydroLog account, also call `posthog.identify(userId, { $delete: true })` to mark for deletion. Sentry lets you delete users via API.
- **No PII in events** — already covered by the scrubber.

## Common gotchas

**Events appear in PostHog but the user is "anonymous"** — You called `track()` before `identify()`. Fix the order; PostHog handles the merge once `identify` runs.

**Sentry shows "minified" stack traces** — Sourcemaps not uploaded. Re-run `eas build` with `SENTRY_AUTH_TOKEN` set, or upload sourcemaps manually with `sentry-cli`.

**Crashes from JS thread don't reach Sentry** — Make sure you're using `Sentry.wrap(App)` AND `Sentry.init()` is called before the first render.

**Way too many events in PostHog** — You're tracking `screen_viewed` on every navigation, or auto-instrumentation is on. Cap to ~10 named events; let PostHog auto-track the rest.

**Sentry quota burn** — `tracesSampleRate: 1.0` in production sends every transaction. Drop to 0.1 or lower.

## What "done" looks like

- A test user runs through onboarding and you see the funnel in PostHog Live Events
- Throwing an error in dev shows up in Sentry with a real stack trace and React component tree
- A paywall view → purchase → cancellation shows the right events in sequence
- `Sentry.captureException` calls show up tagged correctly
- No `email`, `name`, or other PII appears in any event payload (verified by inspecting Live Events)
