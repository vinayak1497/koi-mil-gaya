import { WifiOff, MapPin, Phone, Navigation, ShieldAlert, LifeBuoy } from "lucide-react";

// Standalone dummy screen — NOT wired into the app flow. Reachable only by
// visiting /lastscreenhole directly. Shown as a last-resort fallback when the
// local network itself is blocked/unreachable: tell the user to walk to a
// support area and point them at the nearest police station.

// Dummy/static data — replace with real booth + station data later.
const NEAREST_STATION = {
  name: "Mela Police Station — Sector 4",
  distance: "350 m",
  walkTime: "approx. 5 min walk",
  direction: "Head towards the Hanuman Temple gate, then turn right at the main flag tower.",
  phone: "100",
};

const SUPPORT_BOOTH = {
  name: "Help & Lost-Persons Booth",
  distance: "120 m",
  direction: "Look for the orange tent near the central announcement tower.",
};

export default function LastScreenHole() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-md space-y-5">
        {/* Network blocked banner */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-red-100">
            <WifiOff className="h-11 w-11 text-red-600" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">Network is Blocked</h1>
          <p className="mt-2 text-base text-stone-600">
            We can&apos;t connect right now. Please don&apos;t wait here — walk to the
            nearest <strong>support area</strong> or <strong>police station</strong> below and
            ask a volunteer or officer for help.
          </p>
        </div>

        {/* Support booth card */}
        <section className="rounded-2xl border border-saffron-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-2 text-saffron-700">
            <LifeBuoy className="h-5 w-5" />
            <h2 className="text-base font-bold">Nearest Support Area</h2>
          </div>
          <p className="font-semibold text-ink">{SUPPORT_BOOTH.name}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-stone-600">
            <MapPin className="h-4 w-4 text-saffron-600" /> {SUPPORT_BOOTH.distance} away
          </p>
          <p className="mt-1 text-sm text-stone-600">{SUPPORT_BOOTH.direction}</p>
        </section>

        {/* Nearest police station card */}
        <section className="rounded-2xl border border-saffron-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-2 text-saffron-700">
            <ShieldAlert className="h-5 w-5" />
            <h2 className="text-base font-bold">Nearest Police Station</h2>
          </div>
          <p className="font-semibold text-ink">{NEAREST_STATION.name}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-stone-600">
            <MapPin className="h-4 w-4 text-saffron-600" /> {NEAREST_STATION.distance} away ·{" "}
            {NEAREST_STATION.walkTime}
          </p>

          <div className="mt-3 flex items-start gap-2 rounded-xl bg-saffron-50 p-3 text-sm text-stone-700">
            <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-saffron-600" />
            <span>{NEAREST_STATION.direction}</span>
          </div>

          <a
            href={`tel:${NEAREST_STATION.phone}`}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-saffron-600 text-base font-semibold text-white transition-colors hover:bg-saffron-700"
          >
            <Phone className="h-5 w-5" /> Call Police ({NEAREST_STATION.phone})
          </a>
        </section>

        <p className="text-center text-xs text-stone-500">
          Stay calm and stay in a visible, open area. Help is nearby.
        </p>
      </div>
    </main>
  );
}
