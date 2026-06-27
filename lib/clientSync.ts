"use client";

// Device → Hub retry loop. If the LAN dropped at submit time the report is
// still in Dexie with pushed=0; this drains that queue whenever the device can
// reach the hub again. Mount <ClientSync/> once in the layout.

import { useEffect } from "react";
import { getUnpushed, markPushed } from "./db";

async function drain() {
  let pending: Awaited<ReturnType<typeof getUnpushed>>;
  try {
    pending = await getUnpushed();
  } catch {
    return; // Dexie unavailable (SSR / private mode) — nothing to do.
  }
  for (const row of pending) {
    try {
      const { pushed, ...incident } = row; // strip device-only flag
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(incident),
      });
      if (res.ok) await markPushed(row.local_id);
    } catch {
      break; // hub unreachable; try again next tick
    }
  }
}

export function ClientSync() {
  useEffect(() => {
    drain();
    const id = setInterval(drain, 10000);
    const onOnline = () => drain();
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", onOnline);
    };
  }, []);
  return null;
}
