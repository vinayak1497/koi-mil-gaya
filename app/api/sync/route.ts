import { NextResponse } from "next/server";
import { runSync } from "@/lib/sync";
import { listUnsynced } from "@/lib/sqlite";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/sync — manually trigger a push of all unsynced hub rows to Supabase.
// The standalone worker (scripts/sync-worker.mjs) calls this on an interval, but
// the dashboard's "Sync now" button hits it too.
export async function POST() {
  const result = await runSync();
  return NextResponse.json(result);
}

// GET /api/sync — lightweight status: how many records are still queued.
export async function GET() {
  return NextResponse.json({ queued: listUnsynced().length });
}
