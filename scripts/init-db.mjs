// One-shot local hub database initialiser. Creates ./data/kumbh.db with the
// incidents table. Safe to re-run (uses IF NOT EXISTS). Run: npm run db:init
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DB_PATH = process.env.LOCAL_DB_PATH || "./data/kumbh.db";
mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.exec(`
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
CREATE INDEX IF NOT EXISTS idx_incidents_status    ON incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_synced_at ON incidents(synced_at);
CREATE INDEX IF NOT EXISTS idx_incidents_created   ON incidents(created_at DESC);
`);

console.log(`✓ Local hub database ready at ${DB_PATH}`);
db.close();
