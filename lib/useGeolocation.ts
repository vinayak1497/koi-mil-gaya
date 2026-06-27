"use client";

import { useCallback, useState } from "react";

// Geolocation is notoriously unreliable inside iOS/Android captive-portal mini
// browsers AND on plain-HTTP LAN origins. This hook turns every failure mode
// into an explicit, actionable state so the UI can guide the user (turn on GPS,
// grant permission) or fall back to the mandatory landmark text area.
//
// The single biggest gotcha when testing "on a phone": browsers only expose the
// Geolocation API on a SECURE CONTEXT (HTTPS, or localhost). Opening the app via
// http://192.168.x.x on a phone means navigator.geolocation either silently
// fails or never prompts — which is exactly the "it didn't ask to turn on GPS"
// symptom. We detect that up front and say so.

export type GeoStatus =
  | "idle"
  | "loading"
  | "success"
  | "denied" // permission refused by the user
  | "off" // position unavailable — GPS/location services likely switched off
  | "timeout" // no fix in time
  | "insecure" // page not served over HTTPS → API blocked by the browser
  | "unsupported"; // no geolocation API at all

export interface GeoState {
  status: GeoStatus;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  message: string;
  /** True when the user can meaningfully retry (e.g. after enabling GPS). */
  canRetry: boolean;
}

const INITIAL: GeoState = {
  status: "idle",
  latitude: null,
  longitude: null,
  accuracy: null,
  message: "",
  canRetry: true,
};

function isSecure(): boolean {
  if (typeof window === "undefined") return false;
  // localhost is treated as secure by browsers even over http.
  return (
    window.isSecureContext ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1"
  );
}

export function useGeolocation() {
  const [state, setState] = useState<GeoState>(INITIAL);

  const request = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState({
        ...INITIAL,
        status: "unsupported",
        canRetry: false,
        message: "Location is not supported on this device. Please describe nearby landmarks.",
      });
      return;
    }

    if (!isSecure()) {
      // No point even calling getCurrentPosition — the browser will block it.
      setState({
        ...INITIAL,
        status: "insecure",
        canRetry: false,
        message:
          "Location needs a secure (https) connection, so it can't be read here. Please describe nearby landmarks instead.",
      });
      return;
    }

    setState((s) => ({ ...s, status: "loading", message: "Locating you…", canRetry: false }));

    // Hard watchdog — captive-portal browsers frequently never invoke either
    // callback. Without this the button would spin forever.
    const watchdog = setTimeout(() => {
      setState((s) =>
        s.status === "loading"
          ? {
              ...s,
              status: "timeout",
              canRetry: true,
              message:
                "Couldn't get a location fix. Make sure GPS/Location is ON, then tap Retry — or describe nearby landmarks.",
            }
          : s
      );
    }, 13000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(watchdog);
        setState({
          status: "success",
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          message: `Location captured (±${Math.round(pos.coords.accuracy)} m).`,
          canRetry: true,
        });
      },
      (err) => {
        clearTimeout(watchdog);
        // 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE (GPS off / no signal),
        // 3 = TIMEOUT.
        let status: GeoStatus = "off";
        let message =
          "Your phone's Location/GPS seems to be OFF. Please switch it on in your phone settings, then tap Retry — or describe nearby landmarks.";

        if (err.code === err.PERMISSION_DENIED) {
          status = "denied";
          message =
            "Location permission was denied. Allow location for this site and tap Retry — or describe nearby landmarks.";
        } else if (err.code === err.TIMEOUT) {
          status = "timeout";
          message =
            "Location timed out. Make sure GPS is ON and you're not deep indoors, then tap Retry — or describe nearby landmarks.";
        }

        setState({ ...INITIAL, status, canRetry: true, message });
      },
      // maximumAge lets a fresh cached fix satisfy a retry instantly after the
      // user enables GPS; high accuracy still preferred for crowd-level precision.
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }, []);

  return { ...state, request };
}
