# Kumbh Guardian — Phase 1

Offline-first emergency coordination for the Kumbh Mela. A lost pilgrim scans a
QR code, joins a local Wi-Fi captive portal, and submits a help request that is
stored on a local booth server and synced to Supabase when the internet returns.

- **Pilgrim portal** — `/` (mobile-first, GPS + camera + offline save)
- **Volunteer dashboard** — `/dashboard` (real-time, reads the local hub)
- **Find a Person** — `/find` (offline-compatible AI photo/description matching)
- **Stack** — Next.js 14 (App Router) · Tailwind · Dexie.js · better-sqlite3 · Supabase · Anthropic SDK

## Setup

```bash
npm install
cp .env.example .env        # fill in Supabase URL + SERVICE ROLE key (optional for offline demo)
npm run db:init             # create ./data/kumbh.db (the local hub DB)
npm run dev                 # http://localhost:3000  +  /dashboard
```

For a field deployment on the booth machine:

```bash
npm run build
npm start                   # binds 0.0.0.0 so devices on the LAN can reach it
npm run sync:worker         # in a second terminal: drains hub → Supabase when online
```

> The captive portal / DNS redirect to this server is an OS-level network config
> (e.g. `nodogsplash`, `dnsmasq`, or the access point's captive-portal feature)
> and lives outside this app.

## Cloud schema

Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL editor.
The hub authenticates with the **service-role** key; RLS is enabled with no
public policies so pilgrim PII is never readable via the anon key.

## How offline-first works

The form writes to **Dexie first**, then POSTs to the hub; the hub stores in
**SQLite**; a worker pushes unsynced rows to **Supabase**. Every tier dedupes on
a device-generated `local_id`, so retries at any hop are safe. See
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full data path and the
Phase 2 (AI matching) integration seams.

## Find a Person (AI matching, works offline)

Open `/find` (linked from the dashboard). Describe the person and/or upload a
photo, then Search:

- **Online + `ANTHROPIC_API_KEY` set** → Claude (`claude-opus-4-8`) compares the
  query against every registered person's photo + description and returns
  calibrated 0–100 match scores with reasons.
- **Offline, or no key** → falls back automatically to a **local keyword scorer**
  over each person's name, clothing, distinguishing features and last-seen text.
  No internet required — it runs on the hub.

A banner shows which mode was used. Add the key to `.env` to enable AI matching;
leave it blank and the feature still works via local search.

## GPS on a real phone (important)

Browsers only expose the Geolocation API on a **secure context** — `https://` or
`localhost`. Opening the app on a phone via `http://192.168.x.x:3000` means the
location prompt **never appears** and the app falls back to the landmark text
(this is the expected "it didn't ask to turn on GPS" symptom). To get real GPS in
the field, serve the hub over HTTPS, e.g.:

- a self-signed cert / local CA on the booth machine, or
- a tunnel for testing: `npx localtunnel --port 3000` (gives an `https://` URL).

When GPS is reachable, the form distinguishes **permission denied**, **GPS
switched off** (POSITION_UNAVAILABLE), and **timeout**, each with a Retry button
and guidance. A phone cannot be forced to switch on its GPS radio from a web page
— only the OS can — so the landmark + appearance description always remain the
human fallback.

## Verify it runs

```bash
npx tsc --noEmit            # type-check
npm run build               # production build
```
