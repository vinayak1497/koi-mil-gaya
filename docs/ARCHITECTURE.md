# Kumbh Guardian — Architecture (Phase 1)

Offline-first emergency coordination for a massive gathering where cellular
internet frequently collapses. Everything below works on a **local Wi-Fi island**
with no internet, and opportunistically syncs to the cloud when a link returns.

## The three-tier data path

```
 ┌────────────────────┐    ┌──────────────────────┐    ┌────────────────────┐
 │  Pilgrim's phone   │    │   Local Hub (booth)  │    │   Supabase (cloud) │
 │                    │    │                      │    │                    │
 │  IndexedDB (Dexie) │ →  │  SQLite (better-     │ →  │  PostgreSQL +      │
 │  lib/db.ts         │    │  sqlite3) lib/sqlite │    │  Storage           │
 │                    │    │                      │    │                    │
 │  write FIRST, then │    │  source of truth for │    │  central, queried  │
 │  POST to hub       │    │  the dashboard       │    │  when internet up  │
 └────────────────────┘    └──────────────────────┘    └────────────────────┘
        device-first            LAN, always-on              best-effort sync
```

1. **Device-first write** — the form saves to Dexie (`pushed=0`) *before* any
   network call, so a LAN drop at submit time cannot lose a report.
   `lib/clientSync.ts` retries delivery to the hub on an interval + `online` event.
2. **Hub stores authoritatively** — `POST /api/incidents` upserts into local
   SQLite, keyed by `local_id` (idempotent). The volunteer dashboard reads only
   from the hub, so it works with zero internet.
3. **Cloud sync engine** — `lib/sync.ts` probes connectivity, then upserts every
   `synced_at IS NULL` row into Supabase (`onConflict: local_id`). Triggered by
   `POST /api/sync` (dashboard button) and the standalone `scripts/sync-worker.mjs`.

## Why one `local_id` everywhere

The UUID is minted **on the device**. It is the primary key in Dexie and SQLite,
and a `UNIQUE` column in Postgres. Because every tier dedupes on it, the same
report can be retried at any hop any number of times without creating duplicates.

## Identical schemas

`lib/types.ts` is the single source of truth. `supabase/schema.sql` (Postgres),
the `SCHEMA` in `lib/sqlite.ts` (SQLite), and the Dexie store (`lib/db.ts`) all
use the same snake_case field names so a row travels end-to-end with no remapping.

## Geolocation + captive-portal reality

`lib/useGeolocation.ts` treats failure as a first-class state. Inside iOS/Android
captive-portal mini-browsers `getCurrentPosition()` frequently never fires either
callback, so we add a 12s watchdog. On `denied`/`unavailable`/timeout the form
makes the **landmark description required** — the human-readable fallback.

## Why Next.js for the hub (not FastAPI)

A single `next start -H 0.0.0.0` process serves the captive-portal UI, the API,
and the dashboard from one machine — fewer moving parts to run on a field laptop.
The sync logic is plain Node (`lib/sync.ts`) and could be lifted into FastAPI or a
separate service unchanged if a Python hub is preferred later.

## Find a Person — offline-compatible AI matching (Phase 2, implemented)

`/find` lets a volunteer or family member search the local incident registry by
**photo and/or description**. It runs entirely through the local hub, so it works
on the LAN with no internet — `lib/search.ts` picks the strategy:

```
 query (text + optional photo)
        │
        ▼
 POST /api/search ──► lib/search.runSearch()
        │
        ├─ ANTHROPIC_API_KEY set AND isOnline()  ─► Claude (claude-opus-4-8)
        │     vision + structured tool output, scores every candidate 0–100
        │     │  (any AI error) ─────────────────┐
        │                                         ▼
        └─ otherwise / on failure ─► offlineScore(): local keyword scorer over
              name · clothing · features · landmark · language · age · gender
```

Both strategies return the **same shape** (`{ mode, online, note?, results }`),
so the UI is identical; a banner tells the user whether it was AI or offline.
The candidate registry is read straight from SQLite (`getCandidates`) — photos
never leave the hub, and the search degrades gracefully with no key and no net.
Verified: online run scored an exact match 96 vs 2; offline keyword run scored
the same match 100 with the probe unreachable.

Key files: `lib/search.ts` (engine), `app/api/search/route.ts` (route),
`app/find/page.tsx` (UI), `components/MatchCard.tsx` (scored result card).
`ANTHROPIC_API_KEY` is server-only — never imported into a client component.

## Remaining Phase 2 hooks — still accommodated

- **Stable identity**: `local_id` + structured `age_band`/`gender`/`language`
  give the matcher clean keys to join "lost" reports against "found" sightings.
- **Photos**: stored as compressed base64 now; the `photos` table in
  `schema.sql` is the migration target for moving blobs to Supabase Storage and
  attaching face-embedding vectors (add a `pgvector` column there).
- **Status state machine**: `PENDING → DISPATCHED → RESOLVED` is the seam where a
  matching service can propose candidate matches before a human dispatches.
- **Pure data layer**: all DB access is funnelled through `lib/sqlite.ts` /
  `lib/sync.ts`, so a matching worker can read the same SQLite file or subscribe
  to Supabase without touching the UI.

## Files at a glance

| Concern | File |
| --- | --- |
| Shared types / enums | `lib/types.ts` |
| Device cache | `lib/db.ts`, `lib/clientSync.ts` |
| Image compression | `lib/imageCompression.ts` |
| Geolocation | `lib/useGeolocation.ts` |
| Hub DB | `lib/sqlite.ts` |
| Cloud client | `lib/supabase.ts` |
| Sync engine | `lib/sync.ts` |
| Pilgrim form | `components/IncidentForm.tsx`, `app/page.tsx` |
| Hub API | `app/api/incidents/*`, `app/api/sync/route.ts` |
| Dashboard | `app/dashboard/page.tsx` |
| Find / AI matching | `lib/search.ts`, `app/api/search/route.ts`, `app/find/page.tsx`, `components/MatchCard.tsx` |
| Cloud schema | `supabase/schema.sql` |
| Ops scripts | `scripts/init-db.mjs`, `scripts/sync-worker.mjs` |
