---
name: supabase-mobile-backend
description: Sets up the Supabase backend for a mobile app — Postgres schema with Row Level Security, Supabase Auth (email/Apple/Google), an offline-first sync pattern that stores logs locally first and syncs when online, and an Edge Function for the midnight daily-reset job. Use this skill whenever the user is wiring a mobile app (especially React Native + Expo) to Supabase, asks about RLS policies, mentions auth, talks about offline-first behavior, or needs a daily cron job for HydroLog. Trigger even when they don't say "Supabase" by name — phrases like "store water logs in the cloud", "let users sign in", or "sync logs across devices" all point here.
---

# supabase-mobile-backend

This skill captures the backend layer of HydroLog: a Postgres database in Supabase, RLS so each user only sees their own rows, auth that works with Apple/Google sign-in (required for iOS), an offline-first write strategy, and a midnight reset Edge Function.

The app is *offline-first*. Tapping a glass writes to AsyncStorage immediately so the UI updates without latency. A background sync pushes those rows to Supabase when the device is online. This skill explains how to build that without losing data on either side.

## When this skill kicks in

The user is past the initial scaffold and is connecting the app to a backend. Common signals:

- "set up supabase" / "wire up the backend"
- "I need to store logs in the cloud"
- "let users sign in with Apple"
- "how do I make sure user A can't see user B's data"
- "the midnight reset isn't working"

## Why this stack

**Supabase over Firebase.** Postgres > Firestore for anything with relations or analytics queries. RLS is enforced at the database, not in app code, so a malicious client can't fish other users' rows. Free tier (500MB DB, 50K MAU auth) covers HydroLog's MVP comfortably.

**Offline-first, not online-first.** Writing to Supabase on every tap means the user feels lag and loses logs if their phone is in airplane mode at the gym. Writing to AsyncStorage first, then sync, gives the user instant feedback and zero data loss.

**Edge Functions for cron.** Supabase has built-in scheduled triggers via `pg_cron`. We use that to call an Edge Function at midnight UTC (or per user timezone — see "timezone handling" below) to roll up `today_logs` into a daily history row.

## Step-by-step

### 1. Create the Supabase project

Go to supabase.com, create a new project. Save the project URL and `anon` key — you'll put them in your app. Keep the `service_role` key secret; never put it in the app bundle.

### 2. Schema — `water_logs` and `profiles`

In the SQL editor, run:

```sql
-- Each user has a profile with their goal/units/etc.
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  weight_kg numeric,
  daily_goal_ml integer not null default 2000,
  units_ml boolean not null default true,
  timezone text not null default 'UTC',
  premium boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Each tap logs one row. Storing per-tap (not per-day-total) lets us
-- show timestamps in history charts later, and lets users undo individual logs.
create table water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ml integer not null check (ml > 0 and ml < 5000),
  logged_at timestamptz not null,
  -- local_date is computed in the user's timezone — used for grouping by day
  local_date date not null,
  client_id text,  -- AsyncStorage UUID for dedupe on retry
  created_at timestamptz not null default now()
);

create index water_logs_user_date_idx on water_logs(user_id, local_date desc);
create unique index water_logs_dedupe_idx on water_logs(user_id, client_id) where client_id is not null;
```

`client_id` is critical for offline sync. The phone generates a UUID per log; if a sync retries, the unique index prevents duplicate inserts.

### 3. Enable Row Level Security

This is the single most important step. Without it, anyone with the anon key can read every user's data.

```sql
alter table profiles enable row level security;
alter table water_logs enable row level security;

-- Users can only read/write their own profile
create policy "users read own profile" on profiles
  for select using (auth.uid() = id);

create policy "users update own profile" on profiles
  for update using (auth.uid() = id);

create policy "users insert own profile" on profiles
  for insert with check (auth.uid() = id);

-- Users can only read/write their own logs
create policy "users read own logs" on water_logs
  for select using (auth.uid() = user_id);

create policy "users insert own logs" on water_logs
  for insert with check (auth.uid() = user_id);

create policy "users delete own logs" on water_logs
  for delete using (auth.uid() = user_id);
```

After this, do `select * from water_logs` in the SQL editor. As an admin you'll see everything; as an authenticated user from the app you'll see only their rows. Test it.

### 4. Auth setup

In Supabase Dashboard → Authentication → Providers, enable:

- **Email** — leave default
- **Apple** — required for iOS App Store if you offer any third-party sign-in. You'll need an Apple Developer account and a Services ID. Supabase has a step-by-step doc; follow it exactly.
- **Google** — for Android. You set up a Google Cloud OAuth client and paste the client IDs into Supabase.

In your app, install the SDK:

```bash
npx expo install @supabase/supabase-js
npx expo install expo-apple-authentication  # iOS
npx expo install expo-auth-session expo-crypto  # Google
```

### 5. The Supabase client

Create `src/lib/supabase.ts`:

```typescript
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,  // important for RN — there's no URL bar
  },
});
```

Put the URL and anon key in `.env` and reference via `EXPO_PUBLIC_*`. Add `.env` to `.gitignore`.

### 6. Offline-first sync pattern

The Zustand store from the scaffolding skill is the source of truth on the device. Add a `syncQueue` and a `pushPending` action:

```typescript
// In hydrationStore.ts
type PendingLog = LogEntry & { client_id: string; synced: boolean };

// ... add to state
syncQueue: PendingLog[];

logWater: (ml) => {
  const entry: PendingLog = {
    id: Date.now().toString(),
    client_id: crypto.randomUUID(),  // expo-crypto
    ml,
    timestamp: Date.now(),
    synced: false,
  };
  set((s) => ({
    todayLogs: [...s.todayLogs, entry],
    syncQueue: [...s.syncQueue, entry],
  }));
  // Fire-and-forget — don't block the UI
  get().pushPending();
},

pushPending: async () => {
  const { syncQueue } = get();
  const unsent = syncQueue.filter((e) => !e.synced);
  if (unsent.length === 0) return;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;  // Will retry on next log or on app foreground

  const rows = unsent.map((e) => ({
    user_id: user.id,
    ml: e.ml,
    logged_at: new Date(e.timestamp).toISOString(),
    local_date: new Date(e.timestamp).toLocaleDateString('en-CA'),  // YYYY-MM-DD in local tz
    client_id: e.client_id,
  }));

  const { error } = await supabase.from('water_logs').upsert(rows, {
    onConflict: 'user_id,client_id',
    ignoreDuplicates: true,
  });

  if (!error) {
    set((s) => ({
      syncQueue: s.syncQueue.map((e) => ({ ...e, synced: true })),
    }));
  }
  // On error: leave synced=false. Next call retries.
},
```

Call `pushPending()` on app foreground (using `AppState.addEventListener('change', ...)`) so logs entered offline get pushed when connectivity returns.

### 7. Daily reset Edge Function

The user's `today_logs` should clear at midnight in their local timezone. Don't do this on the device (clock changes / time-zone tricks break it). Do it server-side.

Create the function: `supabase functions new daily-rollup`. In `index.ts`:

```typescript
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // For each user whose local time is around midnight, no-op needed —
  // since `local_date` is stored on every row, "today" is just the rows
  // matching today's local_date. The history view queries by date.
  // This function is here to compute *streaks* and weekly summaries.

  // Example: compute yesterday's totals per user and update a daily_summary table.
  // (Schema for daily_summary is left as an exercise — same RLS pattern.)

  return new Response('ok');
});
```

Schedule it with `pg_cron`:

```sql
select cron.schedule(
  'daily-rollup',
  '5 0 * * *',  -- 00:05 UTC every day
  $$ select net.http_post(
    'https://YOUR_PROJECT.supabase.co/functions/v1/daily-rollup',
    '{}',
    'application/json',
    array[('Authorization','Bearer ' || current_setting('app.settings.service_role'))]::http_header[]
  ) $$
);
```

Deploy with `supabase functions deploy daily-rollup`.

### 8. Timezone handling

This is the bit that bites everyone. Rules of thumb:

- **Store timestamps in UTC** in `logged_at`. Always.
- **Store the local date** (`YYYY-MM-DD` in the user's timezone) in `local_date`. This is what you group by for "today" and "this week."
- **Read the user's timezone from `profiles.timezone`** and update it when the device's `Intl.DateTimeFormat().resolvedOptions().timeZone` changes (rare but happens when traveling).
- **Don't trust the device's clock for the "is it midnight?" check.** Use server-computed boundaries instead.

## Common gotchas

**"new row violates row-level security policy"** — Your insert is missing `user_id` or sending one that doesn't match `auth.uid()`. Always set `user_id: user.id` from the auth response.

**Auth session lost on app restart** — You forgot `storage: AsyncStorage` in the createClient options. The default is web-only `localStorage`, which doesn't exist in RN.

**Apple Sign In says "invalid_client"** — The Services ID, Bundle ID, and Return URL in Supabase have to match the values registered in Apple Developer exactly. Common mistake: trailing slash on the redirect URL.

**Logs duplicate after retry** — You're inserting without `client_id`, or your unique index on `(user_id, client_id)` isn't there. Without it, every retry creates a new row.

**Edge Function gets 401** — `Authorization: Bearer <service_role>` header missing on the cron call, or you used `anon` key instead of `service_role`.

## What "done" looks like

- A user can sign up with email, log a glass, see it in the Supabase dashboard, force-quit the app, reopen, and the log is still there
- Two test users on two simulators see only their own logs
- An offline log (airplane mode → tap → online) ends up in Supabase with the same `client_id` as the local entry
- The Edge Function has a successful run in the Functions logs at the scheduled time
