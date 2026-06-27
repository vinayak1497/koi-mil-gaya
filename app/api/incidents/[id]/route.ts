import { NextResponse } from "next/server";
import { updateStatus, getIncident } from "@/lib/sqlite";
import type { IncidentStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID: IncidentStatus[] = ["PENDING", "DISPATCHED", "RESOLVED"];

// PATCH /api/incidents/:id — volunteer changes status (e.g. PENDING → DISPATCHED).
// `id` here is the local_id (the dashboard reads straight from the hub).
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  let status: IncidentStatus;
  try {
    ({ status } = (await req.json()) as { status: IncidentStatus });
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!VALID.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 422 });
  }

  const updated = updateStatus(params.id, status);
  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, incident: updated });
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const incident = getIncident(params.id);
  if (!incident) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ incident });
}
