import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ClientSync } from "@/lib/clientSync";

export const metadata: Metadata = {
  title: "Kumbh Guardian — Find Help",
  description: "Offline-first emergency help for lost pilgrims at the Kumbh Mela.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#ea580c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {/* Drains any reports queued on-device when the LAN was unreachable. */}
        <ClientSync />
        {children}
      </body>
    </html>
  );
}
