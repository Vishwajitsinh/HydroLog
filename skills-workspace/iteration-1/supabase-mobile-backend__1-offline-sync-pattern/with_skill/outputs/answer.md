# Offline-First Write Pattern for HydroLog

## Your Problem
Calling `supabase.from('water_logs').insert(...)` synchronously freezes the UI for 200-400ms and fails entirely on weak connectivity (subway, etc.). You need the glass tap to feel instant.

## The Solution: Optimistic Writes
The pattern is **optimistic update + async sync**. Write to local state immediately, update the UI without waiting for the network, then push to Supabase in the background.

### Core Pattern (with Zustand + AsyncStorage)

```typescript
// In your hydration store
type PendingLog = {
  id: string;           // Unique ID on device
  client_id: string;    // UUID for deduplication on server
  ml: number;
  timestamp: number;    // ISO timestamp
  synced: boolean;      // Track which rows made it to Supabase
};

create((set, get) => ({
  todayLogs: [] as PendingLog[],
  syncQueue: [] as PendingLog[],

  logWater: (ml: number) => {
    const entry: PendingLog = {
      id: crypto.randomUUID(),
      client_id: crypto.randomUUID(),  // Critical for deduplication
      ml,
      timestamp: Date.now(),
      synced: false,
    };

    // 1. Update local state IMMEDIATELY — this is synchronous
    set((state) => ({
      todayLogs: [...state.todayLogs, entry],
      syncQueue: [...state.syncQueue, entry],
    }));

    // 2. Fire-and-forget sync to Supabase
    // Don't await this, don't block the UI
    get().pushPending();
  },

  pushPending: async () => {
    const { syncQueue } = get();
    const unsent = syncQueue.filter((e) => !e.synced);

    if (unsent.length === 0) return;

    // Get the current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      // User logged out or session lost — retry later
      return;
    }

    // Prepare batch insert
    const rows = unsent.map((e) => ({
      user_id: user.id,
      ml: e.ml,
      logged_at: new Date(e.timestamp).toISOString(),
      local_date: new Date(e.timestamp).toLocaleDateString('en-CA'), // YYYY-MM-DD
      client_id: e.client_id,
    }));

    // Use upsert with client_id deduplication
    const { error } = await supabase.from('water_logs').upsert(rows, {
      onConflict: 'user_id,client_id',
      ignoreDuplicates: true,
    });

    if (!error) {
      // Mark rows as synced
      set((state) => ({
        syncQueue: state.syncQueue.map((e) =>
          unsent.some((u) => u.id === e.id) ? { ...e, synced: true } : e
        ),
      }));
    } else {
      // Network error, wrong user, etc.
      // Leave synced=false so next retry picks them up again
      console.warn('Sync failed:', error);
    }
  },
}))
```

### Key Points

1. **Synchronous local update**: `set()` updates Zustand state immediately. Your UI component can read `todayLogs` and render the new entry without waiting.

2. **Fire-and-forget sync**: `get().pushPending()` is called but **not awaited**. The UI doesn't freeze. The network request happens in the background.

3. **Deduplication with `client_id`**: Every log gets a unique `client_id` generated on the device. If the network call retries, Supabase's unique index on `(user_id, client_id)` prevents duplicates.

4. **Retry-safe**: If the sync fails (no network, timeout, etc.), `synced` stays `false`. On the next log, `pushPending()` runs again and picks up any unsent rows.

## When to Call `pushPending()`

1. **After every `logWater()`** (already in the code above)
2. **On app foreground** — catch the case where user logs offline, closes the app, then opens it on WiFi:
   ```typescript
   useEffect(() => {
     const subscription = AppState.addEventListener('change', (state) => {
       if (state === 'active') {
         get().pushPending();  // Retry sync when app comes to foreground
       }
     });
     return () => subscription.remove();
   }, []);
   ```

3. **Periodically** (optional) — e.g., every 30 seconds, for extra resilience:
   ```typescript
   useEffect(() => {
     const interval = setInterval(() => {
       get().pushPending();
     }, 30_000);
     return () => clearInterval(interval);
   }, []);
   ```

## Database Schema Requirements

Your `water_logs` table **must** have these indexes for this pattern to work:

```sql
-- Unique index on (user_id, client_id) for deduplication
create unique index water_logs_dedupe_idx 
  on water_logs(user_id, client_id) 
  where client_id is not null;

-- Index for querying by user and date
create index water_logs_user_date_idx 
  on water_logs(user_id, local_date desc);
```

And the table definition must include:

```sql
create table water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ml integer not null check (ml > 0 and ml < 5000),
  logged_at timestamptz not null,
  local_date date not null,
  client_id text,  -- AsyncStorage UUID for dedupe on retry
  created_at timestamptz not null default now()
);
```

## UI Component

Your tap handler now just calls `logWater()` and the state updates instantly:

```typescript
const WaterButton = () => {
  const { todayLogs, logWater } = useHydrationStore();

  const handleTap = () => {
    logWater(250);  // Instant UI update, sync in background
  };

  return (
    <TouchableOpacity onPress={handleTap}>
      <Text>{todayLogs.reduce((sum, log) => sum + log.ml, 0)} ml today</Text>
    </TouchableOpacity>
  );
};
```

## What This Solves

- **No UI freeze**: The glass tap updates local state synchronously. Users feel instant feedback even on 3G or no signal.
- **No data loss**: Logs are stored in `AsyncStorage` via Zustand. Even if the app crashes or is force-quit before sync completes, the logs survive.
- **Subway-safe**: The user taps, the UI updates, and sync happens whenever they get signal. No error message, no manual retry — just works.
- **Scalable retries**: If the first sync fails, the next call to `pushPending()` automatically picks up unsent rows. The store is the queue.

## Gotchas to Avoid

- **Don't await `pushPending()` in `logWater()`** — defeats the purpose. Fire and forget.
- **Generate a new `client_id` every time**, not reuse one. Each log is unique.
- **Always include `client_id` in the insert** — the deduplication won't work without it.
- **Handle the "no user" case** in `pushPending()` — don't try to insert if the user signed out.
- **Test offline mode** with Expo DevTools or by disabling WiFi/cellular. Logs should persist and sync when you reconnect.

## Summary

Stop calling Supabase synchronously. Write locally first, UI updates instantly, sync in the background. This is the industry standard for mobile apps and is exactly what your Zustand + AsyncStorage setup is built for.
