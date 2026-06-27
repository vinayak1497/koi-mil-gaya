"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Phone, Languages, RefreshCw, CloudUpload, Users, Shirt, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";
import { AGE_BANDS, GENDERS, type Incident, type IncidentStatus } from "@/lib/types";

const label = <T extends { value: string; label: string }>(arr: T[], v: string) =>
  arr.find((a) => a.value === v)?.label ?? "—";

const STATUS_STYLES: Record<IncidentStatus, string> = {
  PENDING: "bg-red-100 text-red-800 border-red-200",
  DISPATCHED: "bg-amber-100 text-amber-800 border-amber-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export default function Dashboard() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [queued, setQueued] = useState<number>(0);
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([
        fetch("/api/incidents", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/sync", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setIncidents(a.incidents ?? []);
      setQueued(s.queued ?? 0);
    } catch {
      /* hub momentarily unreachable; next poll retries */
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000); // near-real-time feel
    return () => clearInterval(id);
  }, [load]);

  async function setStatus(local_id: string, status: IncidentStatus) {
    // Optimistic update for instant feedback at the booth.
    setIncidents((prev) => prev.map((i) => (i.local_id === local_id ? { ...i, status } : i)));
    await fetch(`/api/incidents/${local_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function syncNow() {
    setSyncing(true);
    setLastError(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" }).then((r) => r.json());
      if (res.skippedReason) setLastError(res.skippedReason);
      else if (res.failed > 0) setLastError(`${res.failed} record(s) failed to sync.`);
    } catch {
      setLastError("Sync request failed.");
    } finally {
      setSyncing(false);
      load();
    }
  }

  const pending = incidents.filter((i) => i.status === "PENDING");
  const active = incidents.filter((i) => i.status === "DISPATCHED");

  return (
    <main className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-saffron-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-saffron-600" />
            <div>
              <h1 className="text-lg font-extrabold text-ink">Volunteer Dispatch</h1>
              <p className="text-xs text-stone-500">Kumbh Guardian — Local Booth</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-stone-600 sm:inline">
              <CloudUpload className="mr-1 inline h-4 w-4" />
              {queued} awaiting cloud sync
            </span>
            <Link
              href="/find"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-saffron-600 px-5 text-base font-semibold text-white transition-colors hover:bg-saffron-700"
            >
              <Search className="h-4 w-4" /> Find a Person
            </Link>
            <Button variant="secondary" onClick={syncNow} disabled={syncing}>
              <CloudUpload className={syncing ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
            <Button variant="ghost" onClick={load} aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {lastError && (
          <p className="bg-amber-50 px-6 py-2 text-center text-sm text-amber-800">{lastError}</p>
        )}
      </header>

      <div className="mx-auto max-w-6xl px-6 py-6">
        <div className="mb-5 grid grid-cols-3 gap-3">
          <Stat label="Pending" value={pending.length} tone="text-red-600" />
          <Stat label="Responding" value={active.length} tone="text-amber-600" />
          <Stat label="Total today" value={incidents.length} tone="text-saffron-700" />
        </div>

        {incidents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-saffron-200 bg-white p-12 text-center text-stone-500">
            No reports yet. New alerts appear here automatically.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {incidents.map((i) => (
              <IncidentCard key={i.local_id} incident={i} onStatus={setStatus} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-2xl border border-saffron-200 bg-white p-4">
      <div className={`text-3xl font-extrabold ${tone}`}>{value}</div>
      <div className="text-sm font-medium text-stone-500">{label}</div>
    </div>
  );
}

function IncidentCard({
  incident: i,
  onStatus,
}: {
  incident: Incident;
  onStatus: (id: string, s: IncidentStatus) => void;
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-saffron-200 bg-white shadow-sm">
      <div className="flex items-start gap-3 p-4">
        {i.photo_base64 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={i.photo_base64} alt={i.reporter_name} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-saffron-50 text-2xl font-bold text-saffron-400">
            {i.reporter_name?.[0]?.toUpperCase() ?? "?"}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-base font-bold text-ink">{i.reporter_name}</h3>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[i.status]}`}>
              {i.status}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">{timeAgo(i.created_at)}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-stone-700">
            <Phone className="h-3.5 w-3.5 text-saffron-600" /> {i.reporter_phone}
          </p>
          <p className="text-xs text-stone-500">
            {label(AGE_BANDS, i.missing_person_age_band)} · {label(GENDERS, i.missing_person_gender)}
            <span className="ml-1 inline-flex items-center gap-0.5">
              <Languages className="h-3 w-3" /> {i.primary_language}
            </span>
          </p>
        </div>
      </div>

      <div className="space-y-2 px-4 pb-3">
        <div className="rounded-xl bg-saffron-50 p-3 text-sm text-stone-700">
          <div className="mb-1 flex items-center gap-1 font-semibold text-saffron-700">
            <MapPin className="h-4 w-4" /> Location
          </div>
          {i.latitude != null && i.longitude != null ? (
            <a
              className="text-saffron-700 underline"
              href={`https://maps.google.com/?q=${i.latitude},${i.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              {i.latitude.toFixed(5)}, {i.longitude.toFixed(5)} (open map)
            </a>
          ) : (
            <span className="text-stone-500">No GPS</span>
          )}
          {i.landmark_description && <p className="mt-1">{i.landmark_description}</p>}
        </div>

        {(i.clothing_description || i.distinguishing_features) && (
          <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            <div className="mb-1 flex items-center gap-1 font-semibold text-stone-600">
              <Shirt className="h-4 w-4" /> Appearance
            </div>
            {i.clothing_description && (
              <p><span className="font-medium">Wearing:</span> {i.clothing_description}</p>
            )}
            {i.distinguishing_features && (
              <p><span className="font-medium">Features:</span> {i.distinguishing_features}</p>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto flex gap-2 border-t border-saffron-100 p-3">
        {i.status === "PENDING" && (
          <Button className="flex-1" onClick={() => onStatus(i.local_id, "DISPATCHED")}>
            Acknowledge & Dispatch
          </Button>
        )}
        {i.status === "DISPATCHED" && (
          <Button variant="success" className="flex-1" onClick={() => onStatus(i.local_id, "RESOLVED")}>
            Mark Reunited
          </Button>
        )}
        {i.status === "RESOLVED" && (
          <Button variant="secondary" className="flex-1" onClick={() => onStatus(i.local_id, "PENDING")}>
            Re-open
          </Button>
        )}
      </div>
    </article>
  );
}
