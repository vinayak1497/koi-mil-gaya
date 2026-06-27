import { NextResponse } from "next/server";
import { upsertIncident, listIncidents } from "@/lib/sqlite";
import type { Incident } from "@/lib/types";

export const runtime = "nodejs"; // better-sqlite3 needs the Node runtime
export const dynamic = "force-dynamic";

// POST /api/incidents — receive a report from a pilgrim's device and store it in
// the local hub SQLite. Idempotent on local_id (safe to retry).
export async function POST(req: Request) {
  let body: Incident;
  try {
    body = (await req.json()) as Incident;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.local_id || !body.reporter_name || !body.reporter_phone) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 422 });
  }

  const saved = upsertIncident({
    ...body,
    status: body.status ?? "PENDING",
    created_at: body.created_at ?? new Date().toISOString(),
    synced_at: null, // hub stores it, cloud sync happens separately
  });

  return NextResponse.json({ ok: true, incident: saved }, { status: 201 });
}

// GET /api/incidents — feed for the volunteer dashboard.
export async function GET() {
  return NextResponse.json({ incidents: listIncidents() });
}
