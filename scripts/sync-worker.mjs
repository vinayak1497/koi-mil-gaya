// Standalone background sync worker — the "CRON job" that constantly watches for
// internet and drains the local hub into Supabase. Run alongside the Next.js
// server: `npm run sync:worker`. It simply pokes the in-app /api/sync endpoint
// on an interval so all DB logic stays in one place (lib/sync.ts).
//
// Alternative: schedule this via OS cron / Task Scheduler instead of looping.

const BASE = process.env.HUB_URL || "http://localhost:3000";
const INTERVAL = Number(process.env.SYNC_INTERVAL_MS || 15000);

async function tick() {
  try {
    const res = await fetch(`${BASE}/api/sync`, { method: "POST" });
    const data = await res.json();
    const stamp = new Date().toISOString();
    if (data.skippedReason) {
      console.log(`[${stamp}] idle — ${data.skippedReason}`);
    } else {
      console.log(`[${stamp}] online=${data.online} pushed=${data.pushed} failed=${data.failed}`);
      if (data.errors?.length) console.warn("  errors:", data.errors);
    }
  } catch (e) {
    console.error(`[${new Date().toISOString()}] hub unreachable:`, e.message);
  }
}

console.log(`Kumbh Guardian sync worker → ${BASE} every ${INTERVAL}ms`);
tick();
setInterval(tick, INTERVAL);
