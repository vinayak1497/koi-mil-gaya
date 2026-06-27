"use client";

// Dexie.js (IndexedDB) store on the PILGRIM'S DEVICE.
// This is the first write target: if the local Wi-Fi drops the instant the
// pilgrim hits submit, the report is still safe in the browser and gets pushed
// to the hub on the next opportunity.

import Dexie, { type Table } from "dexie";
import type { Incident } from "./types";

// The stored row extends the canonical Incident with a device-only `pushed`
// flag (never sent to the cloud) used to drive the retry queue.
export interface StoredIncident extends Incident {
  /** 0 = still needs to be delivered to the local hub, 1 = hub acknowledged. */
  pushed: 0 | 1;
}

class KumbhDB extends Dexie {
  incidents!: Table<StoredIncident, string>; // primary key = local_id

  constructor() {
    super("kumbh_guardian");
    // Indexes mirror the columns we query on. Dexie cannot index `null`, so the
    // retry queue keys off a numeric `pushed` flag (0/1) rather than synced_at.
    this.version(1).stores({
      incidents: "local_id, pushed, status, created_at",
    });
  }
}

export const db = (typeof window !== "undefined" ? new KumbhDB() : null) as KumbhDB;

/** Persist a report locally BEFORE attempting any network call. */
export async function saveIncidentLocally(incident: Incident): Promise<void> {
  await db.incidents.put({ ...incident, pushed: 0 });
}

/** Mark a record as delivered to the hub. */
export async function markPushed(local_id: string): Promise<void> {
  await db.incidents.update(local_id, { pushed: 1 });
}

/** Everything the device still owes the hub. */
export async function getUnpushed(): Promise<StoredIncident[]> {
  return db.incidents.where("pushed").equals(0).toArray();
}
