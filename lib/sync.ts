import "server-only";

// The sync engine core, shared by the /api/sync route and the standalone
// background worker. Pulls every unsynced row from the local SQLite hub and
// upserts it into Supabase keyed by local_id (idempotent — safe to run forever).

import { listUnsynced, markSynced } from "./sqlite";
import { getSupabase } from "./supabase";

export interface SyncResult {
  online: boolean;
  attempted: number;
  pushed: number;
  failed: number;
  errors: string[];
  skippedReason?: string;
}

/** Cheap connectivity probe — is the wider internet reachable right now? */
export async function isOnline(): Promise<boolean> {
  const probe = process.env.SYNC_PROBE_URL || "https://www.google.com/generate_204";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    await fetch(probe, { method: "HEAD", signal: ctrl.signal, cache: "no-store" });
    clearTimeout(t);
    return true;
  } catch {
    return false;
  }
}

export async function runSync(): Promise<SyncResult> {
  const result: SyncResult = { online: false, attempted: 0, pushed: 0, failed: 0, errors: [] };

  const supabase = getSupabase();
  if (!supabase) {
    result.skippedReason = "Supabase not configured (no service-role key).";
    return result;
  }

  if (!(await isOnline())) {
    result.skippedReason = "Internet unreachable — staying queued on the hub.";
    return result;
  }
  result.online = true;

  const pending = listUnsynced();
  result.attempted = pending.length;

  for (const row of pending) {
    try {
      const syncedAt = new Date().toISOString();
      const { data, error } = await supabase
        .from("incidents")
        .upsert(
          {
            local_id: row.local_id,
            reporter_name: row.reporter_name,
            reporter_phone: row.reporter_phone,
            missing_person_age_band: row.missing_person_age_band || null,
            missing_person_gender: row.missing_person_gender || null,
            primary_language: row.primary_language,
            latitude: row.latitude,
            longitude: row.longitude,
            landmark_description: row.landmark_description,
            clothing_description: row.clothing_description || null,
            distinguishing_features: row.distinguishing_features || null,
            photo_base64: row.photo_base64,
            status: row.status,
            created_at: row.created_at,
            synced_at: syncedAt,
          },
          { onConflict: "local_id" }
        )
        .select("id")
        .single();

      if (error) throw error;
      markSynced(row.local_id, data!.id as string, syncedAt);
      result.pushed++;
    } catch (e: unknown) {
      result.failed++;
      result.errors.push(`${row.local_id}: ${(e as Error).message}`);
    }
  }

  return result;
}
