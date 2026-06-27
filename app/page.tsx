import IncidentForm from "@/components/IncidentForm";
import { ShieldCheck } from "lucide-react";

// The captive-portal landing page. A lost pilgrim scans the QR, joins the local
// Wi-Fi, and lands straight here — no external internet required.
export default function Page() {
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-16 pt-6">
      <header className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-saffron-600 text-white shadow-sm">
          <ShieldCheck className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Kumbh Guardian</h1>
        <p className="mt-1 text-base text-stone-600">
          Lost or need help? Fill this in and a volunteer will come to you.
        </p>
      </header>

      <IncidentForm />
    </main>
  );
}
