"use client";

import { useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { Camera, MapPin, Loader2, CheckCircle2, AlertTriangle, ShieldCheck, RefreshCw, Shirt } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, Select } from "@/components/ui/field";
import { useGeolocation } from "@/lib/useGeolocation";
import { compressToBase64 } from "@/lib/imageCompression";
import { saveIncidentLocally, markPushed } from "@/lib/db";
import {
  AGE_BANDS,
  GENDERS,
  LANGUAGES,
  CLOTHING_CHIPS,
  FEATURE_CHIPS,
  type Incident,
} from "@/lib/types";

type Phase = "form" | "submitting" | "done";

export default function IncidentForm() {
  const geo = useGeolocation();
  const fileRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("form");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    reporter_name: "",
    reporter_phone: "",
    missing_person_age_band: "",
    missing_person_gender: "",
    primary_language: "Hindi",
    landmark_description: "",
    clothing_description: "",
    distinguishing_features: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Append a chip's text to a field, avoiding duplicates, comma-separated.
  const addChip = (k: keyof typeof form, chip: string) =>
    setForm((f) => {
      const current = f[k];
      const parts = current.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.some((p) => p.toLowerCase() === chip.toLowerCase())) return f;
      return { ...f, [k]: [...parts, chip].join(", ") };
    });

  // Landmark becomes REQUIRED whenever GPS did not succeed.
  const gpsOk = geo.status === "success";
  const landmarkRequired = !gpsOk;

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      setPhoto(await compressToBase64(file));
    } catch {
      setError("Could not process the photo. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.reporter_name.trim() || !form.reporter_phone.trim()) {
      setError("Please enter the contact name and phone number.");
      return;
    }
    if (landmarkRequired && !form.landmark_description.trim()) {
      setError("Location is unavailable — please describe the landmarks around you.");
      return;
    }

    const incident: Incident = {
      local_id: uuidv4(),
      reporter_name: form.reporter_name.trim(),
      reporter_phone: form.reporter_phone.trim(),
      missing_person_age_band: form.missing_person_age_band as Incident["missing_person_age_band"],
      missing_person_gender: form.missing_person_gender as Incident["missing_person_gender"],
      primary_language: form.primary_language,
      latitude: gpsOk ? geo.latitude : null,
      longitude: gpsOk ? geo.longitude : null,
      landmark_description: form.landmark_description.trim(),
      clothing_description: form.clothing_description.trim(),
      distinguishing_features: form.distinguishing_features.trim(),
      photo_base64: photo,
      status: "PENDING",
      created_at: new Date().toISOString(),
      synced_at: null,
    };

    setPhase("submitting");

    // 1) Device-first: persist to IndexedDB so a LAN drop can't lose the report.
    try {
      await saveIncidentLocally(incident);
    } catch {
      setError("Could not save on your device. Please try again.");
      setPhase("form");
      return;
    }

    // 2) Best-effort delivery to the local hub. Failure is non-fatal — the
    //    record stays queued in Dexie and the client sync loop retries later.
    try {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(incident),
      });
      if (res.ok) await markPushed(incident.local_id);
    } catch {
      /* queued locally; retried by lib/clientSync */
    }

    setPhase("done");
  }

  if (phase === "done") return <SuccessScreen />;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* ── Location (top, prominent, per requirement) ─────────────────── */}
      <section className="rounded-2xl border border-saffron-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2 text-ink">
          <MapPin className="h-5 w-5 text-saffron-600" />
          <h2 className="text-base font-bold">Your Location</h2>
        </div>

        {geo.status !== "success" ? (
          <>
            {/* A failed/blocked state still shows a button so the user can retry
                after switching GPS on; "insecure"/"unsupported" can't retry. */}
            <Button
              type="button"
              size="lg"
              variant="primary"
              className="w-full"
              onClick={geo.request}
              disabled={geo.status === "loading" || (geo.status !== "idle" && !geo.canRetry)}
            >
              {geo.status === "loading" ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Locating…
                </>
              ) : geo.status === "idle" ? (
                <>
                  <MapPin className="h-5 w-5" /> Share My Location
                </>
              ) : geo.canRetry ? (
                <>
                  <RefreshCw className="h-5 w-5" /> Retry Location
                </>
              ) : (
                <>
                  <MapPin className="h-5 w-5" /> Location Unavailable
                </>
              )}
            </Button>

            {geo.message && geo.status !== "loading" && geo.status !== "idle" && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {geo.message}
              </p>
            )}
          </>
        ) : (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> {geo.message}
          </p>
        )}

        {/* Landmark: always shown, REQUIRED when GPS failed. */}
        <div className="mt-4">
          <Field
            label="Describe nearby landmarks"
            required={landmarkRequired}
            hint="e.g. Near Hanuman Temple, Blue Tent 4, large banyan tree, Sharma Tea Stall"
          >
            <Textarea
              value={form.landmark_description}
              onChange={set("landmark_description")}
              placeholder={
                landmarkRequired
                  ? "GPS unavailable — please describe what is around you so a volunteer can find you."
                  : "Optional, but helps the volunteer reach you faster."
              }
            />
          </Field>
        </div>
      </section>

      {/* ── Who needs help ────────────────────────────────────────────── */}
      <section className="space-y-4">
        <Field label="Your name (the person reporting)" required>
          <Input value={form.reporter_name} onChange={set("reporter_name")} placeholder="Full name" autoComplete="name" />
        </Field>

        <Field label="Family / emergency contact phone" required hint="A number a volunteer can call to reunite you.">
          <Input
            value={form.reporter_phone}
            onChange={set("reporter_phone")}
            placeholder="+91 XXXXX XXXXX"
            inputMode="tel"
            autoComplete="tel"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Age group">
            <Select value={form.missing_person_age_band} onChange={set("missing_person_age_band")}>
              <option value="">Select…</option>
              {AGE_BANDS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Gender">
            <Select value={form.missing_person_gender} onChange={set("missing_person_gender")}>
              <option value="">Select…</option>
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Primary language" hint="So we send a volunteer who can speak with you.">
          <Select value={form.primary_language} onChange={set("primary_language")}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </Select>
        </Field>
      </section>

      {/* ── Appearance: helps a volunteer spot the person in a crowd ──── */}
      <section className="rounded-2xl border border-saffron-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Shirt className="h-5 w-5 text-saffron-600" />
          <h2 className="text-base font-bold text-ink">What do you look like?</h2>
        </div>

        <div className="space-y-4">
          <Field
            label="What are you wearing?"
            hint="Tap a chip or type — e.g. orange kurta, white dhoti, red dupatta."
          >
            <Textarea
              value={form.clothing_description}
              onChange={set("clothing_description")}
              placeholder="Describe your clothes and their colours."
            />
            <ChipRow chips={CLOTHING_CHIPS} onPick={(c) => addChip("clothing_description", c)} />
          </Field>

          <Field
            label="Any distinguishing features?"
            hint="Tap a chip or type — e.g. spectacles, walking stick, tall, grey hair, a mole."
          >
            <Textarea
              value={form.distinguishing_features}
              onChange={set("distinguishing_features")}
              placeholder="Height/build, glasses, walking aid, marks, anything that stands out."
            />
            <ChipRow chips={FEATURE_CHIPS} onPick={(c) => addChip("distinguishing_features", c)} />
          </Field>
        </div>
      </section>

      {/* ── Photo ─────────────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-saffron-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Camera className="h-5 w-5 text-saffron-600" />
          <h2 className="text-base font-bold text-ink">Add a Photo</h2>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={handlePhoto}
        />

        {photo ? (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="Captured" className="mx-auto max-h-56 rounded-xl object-cover" />
            <Button type="button" variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
              Retake photo
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
          >
            {photoBusy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" /> Compressing…
              </>
            ) : (
              <>
                <Camera className="h-5 w-5" /> Take a Selfie
              </>
            )}
          </Button>
        )}
        <p className="mt-2 text-xs text-stone-500">
          The photo is compressed on your phone to save the local network — it never leaves your device until a volunteer needs it.
        </p>
      </section>

      {error && (
        <p className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={phase === "submitting"}>
        {phase === "submitting" ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" /> Sending…
          </>
        ) : (
          <>
            <ShieldCheck className="h-5 w-5" /> Send for Help
          </>
        )}
      </Button>

      <p className="text-center text-xs text-stone-500">
        Your report is saved on your phone first, so it is safe even if the Wi-Fi drops.
      </p>
    </form>
  );
}

function ChipRow({ chips, onPick }: { chips: string[]; onPick: (c: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {chips.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          className="rounded-full border border-saffron-200 bg-saffron-50 px-3 py-1 text-sm font-medium text-saffron-700 transition-colors hover:bg-saffron-100 active:bg-saffron-200"
        >
          + {c}
        </button>
      ))}
    </div>
  );
}

function SuccessScreen() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
      <CheckCircle2 className="h-16 w-16 text-emerald-600" />
      <h2 className="text-2xl font-bold text-emerald-900">Help is on the way</h2>
      <p className="max-w-sm text-lg font-medium text-emerald-800">
        Stay where you are. A volunteer has been dispatched and will reach you shortly.
      </p>
      <p className="text-sm text-emerald-700">Please keep your phone with you and remain at this spot.</p>
    </div>
  );
}
