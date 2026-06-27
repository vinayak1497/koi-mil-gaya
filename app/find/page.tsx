"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  Camera,
  Loader2,
  Sparkles,
  WifiOff,
  X,
  ArrowLeft,
  Filter,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Textarea, Select } from "@/components/ui/field";
import { MatchCard } from "@/components/MatchCard";
import { compressToBase64 } from "@/lib/imageCompression";
import {
  AGE_BANDS,
  GENDERS,
  LANGUAGES,
  type SearchFilters,
  type SearchResponse,
} from "@/lib/types";

const EMPTY: SearchResponse = { mode: "browse", online: false, results: [] };

export default function FindPage() {
  const fileRef = useRef<HTMLInputElement>(null);

  const [queryText, setQueryText] = useState("");
  const [queryImage, setQueryImage] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [filters, setFilters] = useState<SearchFilters>({});
  const [data, setData] = useState<SearchResponse>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const run = useCallback(
    async (opts: { text: string; image: string | null; filters: SearchFilters }) => {
      setLoading(true);
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            queryText: opts.text,
            queryImage: opts.image,
            filters: opts.filters,
          }),
        });
        const json = (await res.json()) as SearchResponse;
        setData(json);
      } catch {
        setData({ mode: "offline", online: false, note: "Could not reach the local hub.", results: [] });
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Browse the registry on first load.
  useEffect(() => {
    run({ text: "", image: null, filters: {} });
  }, [run]);

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      setQueryImage(await compressToBase64(file));
    } finally {
      setPhotoBusy(false);
    }
  }

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearched(true);
    run({ text: queryText, image: queryImage, filters });
  }

  function onClear() {
    setQueryText("");
    setQueryImage(null);
    setFilters({});
    setSearched(false);
    run({ text: "", image: null, filters: {} });
  }

  const setFilter = (k: keyof SearchFilters) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = { ...filters, [k]: e.target.value || undefined };
    setFilters(next);
    run({ text: searched ? queryText : "", image: searched ? queryImage : null, filters: next });
  };

  return (
    <main className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-saffron-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-3">
          <Link href="/dashboard" className="text-stone-500 hover:text-saffron-700">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <Search className="h-6 w-6 text-saffron-600" />
          <div>
            <h1 className="text-lg font-extrabold text-ink">Find a Person</h1>
            <p className="text-xs text-stone-500">Search the local registry by photo or description</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-6">
        {/* ── Search panel ──────────────────────────────────────────── */}
        <form onSubmit={onSearch} className="rounded-2xl border border-saffron-200 bg-white p-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <Field
              label="Describe the person you are looking for"
              hint="e.g. elderly man, orange kurta, spectacles, walking stick, near Hanuman temple"
            >
              <Textarea
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Clothes, age, distinguishing features, where they were last seen…"
              />
            </Field>

            <div className="flex flex-col items-stretch gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
              {queryImage ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={queryImage} alt="Query" className="h-28 w-28 rounded-xl object-cover" />
                  <button
                    type="button"
                    onClick={() => setQueryImage(null)}
                    className="absolute -right-2 -top-2 rounded-full bg-white p-1 shadow"
                    aria-label="Remove photo"
                  >
                    <X className="h-4 w-4 text-stone-600" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={photoBusy}
                  className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-saffron-200 text-saffron-600 hover:bg-saffron-50"
                >
                  {photoBusy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                  <span className="text-xs font-medium">Add photo</span>
                </button>
              )}
            </div>
          </div>

          {/* Filters */}
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <span className="flex items-center gap-1 text-xs font-semibold text-stone-500">
              <Filter className="h-3.5 w-3.5" /> Filters
            </span>
            <FilterSelect label="Status" value={filters.status ?? ""} onChange={setFilter("status")}
              options={[["PENDING", "Pending"], ["DISPATCHED", "Responding"], ["RESOLVED", "Resolved"]]} />
            <FilterSelect label="Gender" value={filters.gender ?? ""} onChange={setFilter("gender")}
              options={GENDERS.map((g) => [g.value, g.label])} />
            <FilterSelect label="Age" value={filters.age_band ?? ""} onChange={setFilter("age_band")}
              options={AGE_BANDS.map((a) => [a.value, a.label])} />
            <FilterSelect label="Language" value={filters.language ?? ""} onChange={setFilter("language")}
              options={LANGUAGES.map((l) => [l, l])} />
          </div>

          <div className="mt-4 flex gap-2">
            <Button type="submit" className="flex-1" disabled={loading}>
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
              Search
            </Button>
            <Button type="button" variant="secondary" onClick={onClear}>
              Clear
            </Button>
          </div>
        </form>

        {/* ── Mode banner ───────────────────────────────────────────── */}
        {searched && (data.mode === "ai" || data.mode === "offline") && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-sm ${
              data.mode === "ai" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
            }`}
          >
            {data.mode === "ai" ? <Sparkles className="mt-0.5 h-4 w-4" /> : <WifiOff className="mt-0.5 h-4 w-4" />}
            <span>
              <strong>{data.mode === "ai" ? "AI match (online)" : "Offline keyword match"}</strong>
              {data.note ? ` — ${data.note}` : data.mode === "ai" ? " — ranked by Claude vision + description." : ""}
            </span>
          </div>
        )}

        {/* ── Results ───────────────────────────────────────────────── */}
        <div className="mt-5">
          <p className="mb-3 text-sm text-stone-500">
            {loading ? "Searching…" : `${data.results.length} ${searched ? "matches" : "registered"} ${data.results.length === 1 ? "person" : "people"}`}
          </p>

          {data.results.length === 0 && !loading ? (
            <div className="rounded-2xl border border-dashed border-saffron-200 bg-white p-12 text-center text-stone-500">
              No one in the local registry yet. People who register on the help form appear here.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.results.map((r) => (
                <MatchCard
                  key={r.incident.local_id}
                  incident={r.incident}
                  score={r.score}
                  reason={r.reason}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: [string, string][];
}) {
  return (
    <label className="text-xs">
      <span className="mb-1 block font-medium text-stone-500">{label}</span>
      <Select value={value} onChange={onChange} className="h-9 py-1 text-sm">
        <option value="">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </Select>
    </label>
  );
}
