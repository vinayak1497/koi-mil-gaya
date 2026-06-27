"use client";

import { MapPin, Phone, Languages, Shirt } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import { AGE_BANDS, GENDERS, type Incident, type IncidentStatus } from "@/lib/types";

const lookup = <T extends { value: string; label: string }>(arr: T[], v: string) =>
  arr.find((a) => a.value === v)?.label ?? "—";

const STATUS_STYLES: Record<IncidentStatus, string> = {
  PENDING: "bg-red-100 text-red-800 border-red-200",
  DISPATCHED: "bg-amber-100 text-amber-800 border-amber-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

// Colour the relevance badge by confidence band.
function scoreStyle(score: number) {
  if (score >= 70) return "bg-emerald-600 text-white";
  if (score >= 40) return "bg-amber-500 text-white";
  return "bg-stone-300 text-stone-700";
}

export function MatchCard({
  incident: i,
  score,
  reason,
}: {
  incident: Incident;
  score: number | null;
  reason: string;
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
            {score !== null && (
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${scoreStyle(score)}`}>
                {score}% match
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[i.status]}`}>
              {i.status}
            </span>
            <span className="text-xs text-stone-500">{timeAgo(i.created_at)}</span>
          </div>
          <p className="mt-1 flex items-center gap-1 text-sm text-stone-700">
            <Phone className="h-3.5 w-3.5 text-saffron-600" /> {i.reporter_phone}
          </p>
          <p className="text-xs text-stone-500">
            {lookup(AGE_BANDS, i.missing_person_age_band)} · {lookup(GENDERS, i.missing_person_gender)}
            <span className="ml-1 inline-flex items-center gap-0.5">
              <Languages className="h-3 w-3" /> {i.primary_language}
            </span>
          </p>
        </div>
      </div>

      <div className="space-y-2 px-4 pb-3">
        {score !== null && reason && (
          <p className="rounded-xl bg-saffron-50 p-2.5 text-xs italic text-saffron-800">“{reason}”</p>
        )}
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
        {(i.landmark_description || (i.latitude != null && i.longitude != null)) && (
          <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            <div className="mb-1 flex items-center gap-1 font-semibold text-stone-600">
              <MapPin className="h-4 w-4" /> Last seen
            </div>
            {i.latitude != null && i.longitude != null && (
              <a
                className="text-saffron-700 underline"
                href={`https://maps.google.com/?q=${i.latitude},${i.longitude}`}
                target="_blank"
                rel="noreferrer"
              >
                {i.latitude.toFixed(5)}, {i.longitude.toFixed(5)} (map)
              </a>
            )}
            {i.landmark_description && <p>{i.landmark_description}</p>}
          </div>
        )}
      </div>
    </article>
  );
}
