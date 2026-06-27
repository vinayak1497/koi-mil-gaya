import "server-only";

// The LOCAL HUB database — a single SQLite file living on the booth's machine.
// This is the source of truth the volunteer dashboard reads from, and the queue
// the sync engine drains into Supabase. better-sqlite3 is synchronous, which is
// ideal for a single-node local hub (no connection pool, no async ceremony).

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Incident, IncidentStatus } from "./types";

const DB_PATH = process.env.LOCAL_DB_PATH || "./data/kumbh.db";

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL"); // better concurrency for dashboard + writes
  db.exec(SCHEMA);
  migrate(db);
  _db = db;
  return db;
}

// Additive migrations for hubs created before a column existed. SQLite has no
// "ADD COLUMN IF NOT EXISTS", so we diff against PRAGMA table_info.
function migrate(db: Database.Database) {
  const cols = new Set(
    (db.prepare(`PRAGMA table_info(incidents)`).all() as { name: string }[]).map((c) => c.name)
  );
  const additions: Record<string, string> = {
    clothing_description: "TEXT",
    distinguishing_features: "TEXT",
  };
  for (const [name, type] of Object.entries(additions)) {
    if (!cols.has(name)) db.exec(`ALTER TABLE incidents ADD COLUMN ${name} ${type}`);
  }
}

// Mirrors supabase/schema.sql exactly so a row syncs without remapping.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS incidents (
  local_id                TEXT PRIMARY KEY,
  id                      TEXT,
  reporter_name           TEXT,
  reporter_phone          TEXT,
  missing_person_age_band TEXT,
  missing_person_gender   TEXT,
  primary_language        TEXT,
  latitude                REAL,
  longitude               REAL,
  landmark_description    TEXT,
  clothing_description    TEXT,
  distinguishing_features TEXT,
  photo_base64            TEXT,
  status                  TEXT NOT NULL DEFAULT 'PENDING',
  created_at              TEXT NOT NULL,
  synced_at               TEXT
);
CREATE INDEX IF NOT EXISTS idx_incidents_status   ON incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_synced_at ON incidents(synced_at);
CREATE INDEX IF NOT EXISTS idx_incidents_created   ON incidents(created_at DESC);
`;

/** Idempotent insert keyed by local_id — re-POSTing the same report is safe. */
export function upsertIncident(i: Incident): Incident {
  const db = getDb();
  db.prepare(
    `INSERT INTO incidents (
        local_id, id, reporter_name, reporter_phone, missing_person_age_band,
        missing_person_gender, primary_language, latitude, longitude,
        landmark_description, clothing_description, distinguishing_features,
        photo_base64, status, created_at, synced_at
     ) VALUES (
        @local_id, @id, @reporter_name, @reporter_phone, @missing_person_age_band,
        @missing_person_gender, @primary_language, @latitude, @longitude,
        @landmark_description, @clothing_description, @distinguishing_features,
        @photo_base64, @status, @created_at, @synced_at
     )
     ON CONFLICT(local_id) DO UPDATE SET
        status     = excluded.status,
        photo_base64 = COALESCE(excluded.photo_base64, incidents.photo_base64)`
  ).run({
    local_id: i.local_id,
    id: i.id ?? null,
    reporter_name: i.reporter_name,
    reporter_phone: i.reporter_phone,
    missing_person_age_band: i.missing_person_age_band || null,
    missing_person_gender: i.missing_person_gender || null,
    primary_language: i.primary_language,
    latitude: i.latitude,
    longitude: i.longitude,
    landmark_description: i.landmark_description,
    clothing_description: i.clothing_description ?? null,
    distinguishing_features: i.distinguishing_features ?? null,
    photo_base64: i.photo_base64,
    status: i.status ?? "PENDING",
    created_at: i.created_at,
    synced_at: i.synced_at ?? null,
  });
  return getIncident(i.local_id)!;
}

export function getIncident(local_id: string): Incident | undefined {
  return getDb()
    .prepare(`SELECT * FROM incidents WHERE local_id = ?`)
    .get(local_id) as Incident | undefined;
}

export function listIncidents(): Incident[] {
  return getDb()
    .prepare(`SELECT * FROM incidents ORDER BY created_at DESC`)
    .all() as Incident[];
}

/** Rows that still need to reach Supabase. */
export function listUnsynced(): Incident[] {
  return getDb()
    .prepare(`SELECT * FROM incidents WHERE synced_at IS NULL ORDER BY created_at ASC`)
    .all() as Incident[];
}

export function markSynced(local_id: string, cloudId: string, syncedAt: string): void {
  getDb()
    .prepare(`UPDATE incidents SET synced_at = ?, id = ? WHERE local_id = ?`)
    .run(syncedAt, cloudId, local_id);
}

export function updateStatus(local_id: string, status: IncidentStatus): Incident | undefined {
  // Changing status re-opens the record for sync so the cloud reflects dispatch.
  getDb()
    .prepare(`UPDATE incidents SET status = ?, synced_at = NULL WHERE local_id = ?`)
    .run(status, local_id);
  return getIncident(local_id);
}
