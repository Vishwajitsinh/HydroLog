# HydroLog Supabase Schema & RLS Setup

This guide provides the complete SQL to create your schema with Row Level Security (RLS) policies, plus step-by-step verification that the policies work.

## Part 1: Create Tables

Run this in your Supabase SQL Editor:

```sql
-- User profiles: name, weight, daily goal, timezone
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  weight_kg numeric,
  daily_goal_ml integer not null default 2000,
  timezone text not null default 'UTC',
  premium boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Per-tap water logs: ml + timestamp
create table water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ml integer not null check (ml > 0 and ml < 5000),
  logged_at timestamptz not null,
  local_date date not null,
  client_id text,  -- AsyncStorage UUID for deduplicating retries
  created_at timestamptz not null default now()
);

-- Indexes for performance
create index water_logs_user_date_idx on water_logs(user_id, local_date desc);
create unique index water_logs_dedupe_idx on water_logs(user_id, client_id) where client_id is not null;
```

**Why this structure:**

- `profiles.id` is a foreign key to `auth.users(id)`, so deleting a user cascades and removes their profile
- `water_logs.user_id` references the logged-in user — RLS will enforce this
- `local_date` is the user's date in their timezone (stored as `YYYY-MM-DD`), used for grouping by day
- `client_id` prevents duplicates when offline syncs retry (see skill for details)
- Indexes speed up queries like "all logs for user X on date Y" and "deduplicate on retry"

---

## Part 2: Enable Row Level Security & Create Policies

Run this in the same SQL session:

```sql
-- Enable RLS on both tables
alter table profiles enable row level security;
alter table water_logs enable row level security;

-- PROFILES POLICIES
-- Users can read their own profile
create policy "users read own profile" on profiles
  for select using (auth.uid() = id);

-- Users can update their own profile
create policy "users update own profile" on profiles
  for update using (auth.uid() = id);

-- Users can insert their own profile (on signup)
create policy "users insert own profile" on profiles
  for insert with check (auth.uid() = id);

-- WATER_LOGS POLICIES
-- Users can read only their own logs
create policy "users read own logs" on water_logs
  for select using (auth.uid() = user_id);

-- Users can insert logs (only their own)
create policy "users insert own logs" on water_logs
  for insert with check (auth.uid() = user_id);

-- Users can delete their own logs
create policy "users delete own logs" on water_logs
  for delete using (auth.uid() = user_id);
```

**Key points:**

- `auth.uid()` is the currently logged-in user's ID — it's NULL for unauthenticated requests
- `using()` controls **SELECT**, **DELETE** — what rows can be read/deleted
- `with check()` controls **INSERT**, **UPDATE** — what values are allowed
- Without these policies, unauthenticated users (anon key) see nothing; authenticated users see only their rows

---

## Part 3: Verify the Policies Work

### 3a. Test in the SQL Editor (Admin view)

1. Open Supabase Dashboard → SQL Editor
2. Run this query as admin:
   ```sql
   select id, user_id, ml, logged_at from water_logs;
   ```
   **Result:** You see all rows (admin bypass)

### 3b. Test as an Authenticated User (from your app)

Use your React Native app or Supabase Studio's table viewer:

1. **Sign up user A:**
   ```typescript
   const { data, error } = await supabase.auth.signUpWithPassword({
     email: 'alice@example.com',
     password: 'testpass123',
   });
   const userA_id = data.user.id;
   ```

2. **Insert a log as user A:**
   ```typescript
   const { data, error } = await supabase
     .from('water_logs')
     .insert({
       user_id: userA_id,
       ml: 250,
       logged_at: new Date().toISOString(),
       local_date: new Date().toISOString().split('T')[0],
     });
   // Should succeed
   ```

3. **Try to read logs as user A:**
   ```typescript
   const { data, error } = await supabase
     .from('water_logs')
     .select('*');
   // Should return only user A's rows (the one you just inserted)
   ```

4. **Sign out user A, sign in as user B:**
   ```typescript
   await supabase.auth.signOut();
   const { data: userB } = await supabase.auth.signUpWithPassword({
     email: 'bob@example.com',
     password: 'testpass123',
   });
   ```

5. **Try to query as user B:**
   ```typescript
   const { data, error } = await supabase
     .from('water_logs')
     .select('*');
   // Should return empty array — user B has no logs yet
   ```

6. **Try to trick the system (this should fail):**
   ```typescript
   // User B tries to insert a log with user A's ID
   const { data, error } = await supabase
     .from('water_logs')
     .insert({
       user_id: userA_id,  // User A's ID, not user B's
       ml: 500,
       logged_at: new Date().toISOString(),
       local_date: new Date().toISOString().split('T')[0],
     });
   // Error: "new row violates row-level security policy"
   ```

### 3c. Test in Supabase Studio (Table Viewer)

1. Go to Supabase Dashboard → Database → Tables
2. Click `water_logs`, then **Browse** tab
3. Sign in as user A in the top-right corner (you'll see a user icon)
4. **Result:** You see only user A's logs
5. Sign in as user B
6. **Result:** You see only user B's logs (or empty if they have no logs)

### 3d. Automated Test (Optional)

Create a test file `test-rls.ts`:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
);

async function testRLS() {
  console.log('1. Sign up user A...');
  const { data: dataA, error: errA } = await supabase.auth.signUpWithPassword({
    email: `alice-${Date.now()}@example.com`,
    password: 'test123!',
  });
  if (errA) throw errA;
  const userA = dataA.user!.id;
  console.log(`   User A: ${userA}`);

  console.log('2. Insert log as user A...');
  const { error: err1 } = await supabase.from('water_logs').insert({
    user_id: userA,
    ml: 250,
    logged_at: new Date().toISOString(),
    local_date: new Date().toISOString().split('T')[0],
  });
  if (err1) throw err1;
  console.log('   ✓ Inserted');

  console.log('3. Query as user A...');
  const { data: logsA, error: err2 } = await supabase
    .from('water_logs')
    .select('*');
  if (err2) throw err2;
  console.log(`   ✓ User A sees ${logsA.length} log(s)`);

  console.log('4. Sign out & sign up user B...');
  await supabase.auth.signOut();
  const { data: dataB, error: errB } = await supabase.auth.signUpWithPassword({
    email: `bob-${Date.now()}@example.com`,
    password: 'test123!',
  });
  if (errB) throw errB;
  const userB = dataB.user!.id;
  console.log(`   User B: ${userB}`);

  console.log('5. Query as user B (should be empty)...');
  const { data: logsB, error: err3 } = await supabase
    .from('water_logs')
    .select('*');
  if (err3) throw err3;
  console.log(`   ✓ User B sees ${logsB.length} log(s) (expected 0)`);

  console.log('6. User B tries to insert as user A (should fail)...');
  const { error: err4 } = await supabase.from('water_logs').insert({
    user_id: userA,
    ml: 500,
    logged_at: new Date().toISOString(),
    local_date: new Date().toISOString().split('T')[0],
  });
  if (err4 && err4.message.includes('row-level security')) {
    console.log(`   ✓ Correctly blocked: ${err4.message}`);
  } else {
    throw new Error('SECURITY FAILURE: User B was able to insert as user A!');
  }

  console.log('\nAll RLS tests passed!');
}

testRLS().catch(console.error);
```

Run with:
```bash
SUPABASE_URL=<your-url> SUPABASE_ANON_KEY=<your-key> npx ts-node test-rls.ts
```

---

## Part 4: Common Errors & Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `new row violates row-level security policy` on INSERT | Sending wrong `user_id` or missing it | Always set `user_id: auth.uid()` from `supabase.auth.getUser()` |
| No rows returned when querying `water_logs` | RLS is working, but you're looking at the wrong user's data | Sign in as the user who created the logs |
| Admin queries return all rows, app queries return none | RLS is blocking your app's auth | Check that your session is actually authenticated (`supabase.auth.getSession()`) |
| Policies exist but aren't enforced | RLS not enabled on the table | Run `alter table <table_name> enable row level security` |

---

## Part 5: Schema Summary

| Table | Column | Type | Notes |
|-------|--------|------|-------|
| `profiles` | `id` | uuid | PK, FK to auth.users |
| | `name` | text | User's display name |
| | `weight_kg` | numeric | For personalization |
| | `daily_goal_ml` | integer | Default 2000 |
| | `timezone` | text | User's IANA timezone, e.g., "America/Los_Angeles" |
| | `premium` | boolean | Freemium flag |
| | `created_at` | timestamptz | Auto-set on insert |
| | `updated_at` | timestamptz | Auto-set on insert/update |
| `water_logs` | `id` | uuid | PK, auto-generated |
| | `user_id` | uuid | FK to auth.users, enforced by RLS |
| | `ml` | integer | Must be >0 and <5000 |
| | `logged_at` | timestamptz | When the tap occurred (UTC) |
| | `local_date` | date | User's local date (YYYY-MM-DD) for grouping |
| | `client_id` | text | AsyncStorage UUID for dedup on retry |
| | `created_at` | timestamptz | Server timestamp |

---

## Next Steps

1. Run the schema SQL
2. Enable RLS and create the policies
3. Test in Supabase Studio's table viewer (sign in as different users)
4. Test in your app (insert a log, restart, verify it persists)
5. Implement the offline-first sync pattern (see skill for details)
6. Set up auth providers (Apple/Google) in Supabase Dashboard
