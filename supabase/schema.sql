-- ════════════════════════════════════════════════════════════════════════
-- Kumbh Guardian — Supabase (PostgreSQL) Cloud Schema
-- Run this in the Supabase SQL editor for the central project.
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto"; -- for gen_random_uuid()

-- ── incidents ───────────────────────────────────────────────────────────
create table if not exists incidents (
    id                        uuid primary key default gen_random_uuid(),
    local_id                  text not null unique,           -- generated offline, dedupes sync
    reporter_name             text,
    reporter_phone            text,
    missing_person_age_band   text,
    missing_person_gender     text,
    primary_language          text,
    latitude                  double precision,
    longitude                 double precision,
    landmark_description      text,
    clothing_description      text,                           -- what the person is wearing
    distinguishing_features   text,                           -- height/build, spectacles, marks
    photo_base64              text,                           -- inline now; move to Storage in Phase 2
    status                    text not null default 'PENDING',-- PENDING | DISPATCHED | RESOLVED
    created_at                timestamptz not null default now(),
    synced_at                 timestamptz default now()
);

create index if not exists incidents_status_idx     on incidents (status);
create index if not exists incidents_created_at_idx  on incidents (created_at desc);

-- If the table already existed from an earlier run, add the appearance columns.
alter table incidents add column if not exists clothing_description    text;
alter table incidents add column if not exists distinguishing_features text;

-- ── photos (Phase 2: when base64 is migrated out of the row into Storage) ──
-- Kept separate so we can detach heavy image blobs from the hot incident row
-- and reference Supabase Storage objects instead.
create table if not exists photos (
    id            uuid primary key default gen_random_uuid(),
    incident_id   uuid not null references incidents (id) on delete cascade,
    storage_path  text,            -- path within a Supabase Storage bucket
    photo_base64  text,            -- transitional: original inline copy
    created_at    timestamptz not null default now()
);

create index if not exists photos_incident_id_idx on photos (incident_id);

-- ── Upsert helper used by the sync engine ────────────────────────────────
-- The hub pushes rows keyed by local_id; ON CONFLICT keeps cloud idempotent.
-- (The JS sync worker uses supabase.upsert(..., { onConflict: 'local_id' }),
--  this function is provided as an SQL-side equivalent / reference.)
create or replace function upsert_incident(p jsonb)
returns incidents
language plpgsql
as $$
declare
    result incidents;
begin
    insert into incidents (
        local_id, reporter_name, reporter_phone, missing_person_age_band,
        missing_person_gender, primary_language, latitude, longitude,
        landmark_description, clothing_description, distinguishing_features,
        photo_base64, status, created_at, synced_at
    )
    values (
        p->>'local_id', p->>'reporter_name', p->>'reporter_phone',
        p->>'missing_person_age_band', p->>'missing_person_gender',
        p->>'primary_language', (p->>'latitude')::double precision,
        (p->>'longitude')::double precision, p->>'landmark_description',
        p->>'clothing_description', p->>'distinguishing_features',
        p->>'photo_base64', coalesce(p->>'status', 'PENDING'),
        coalesce((p->>'created_at')::timestamptz, now()), now()
    )
    on conflict (local_id) do update set
        status   = excluded.status,
        synced_at = now()
    returning * into result;
    return result;
end;
$$;

-- ── Row Level Security ───────────────────────────────────────────────────
-- The hub authenticates with the SERVICE ROLE key (bypasses RLS). Enable RLS
-- so the anon/public key cannot read pilgrim PII directly from the browser.
alter table incidents enable row level security;
alter table photos    enable row level security;
-- No public policies are created on purpose: only the service role may touch data.
