// Shared domain types used across the device (Dexie), the local hub (SQLite),
// and the cloud (Supabase). Keeping a single source of truth here is what makes
// the offline → online sync "match exactly".

export type IncidentStatus = "PENDING" | "DISPATCHED" | "RESOLVED";

export type AgeBand =
  | "INFANT_0_2"
  | "CHILD_3_12"
  | "TEEN_13_17"
  | "ADULT_18_59"
  | "SENIOR_60_PLUS";

export type Gender = "MALE" | "FEMALE" | "OTHER" | "UNKNOWN";

/**
 * The canonical incident shape. Field names mirror the Supabase columns 1:1
 * (snake_case) so a record can travel device → hub → cloud without remapping.
 */
export interface Incident {
  /** UUID generated on the offline device — prevents duplicates during sync. */
  local_id: string;
  /** Cloud UUID; null until Supabase assigns one. */
  id?: string | null;

  reporter_name: string;
  reporter_phone: string;
  missing_person_age_band: AgeBand | "";
  missing_person_gender: Gender | "";
  primary_language: string;

  /** GPS, present only if the Geolocation API succeeded. */
  latitude: number | null;
  longitude: number | null;
  /** Always collected as a fallback / supplement to GPS. */
  landmark_description: string;

  /** Physical description — what the person is wearing, to help a volunteer
   *  visually identify them in a dense crowd. */
  clothing_description: string;
  /** Distinguishing features: height/build, spectacles, walking stick, marks. */
  distinguishing_features: string;

  /** Heavily compressed client-side image, stored inline as a data URL. */
  photo_base64: string | null;

  status: IncidentStatus;
  created_at: string; // ISO 8601
  /** null = not yet pushed to Supabase. Set to an ISO timestamp once synced. */
  synced_at: string | null;
}

/** Payload the browser POSTs to the local hub. */
export type IncidentSubmission = Omit<Incident, "id" | "synced_at" | "status"> & {
  status?: IncidentStatus;
};

// ── Find / AI matching (Phase 2) ─────────────────────────────────────────
// Searching the local incident registry for a missing person, by description
// and/or photo. Runs AI (Claude vision) when online, local keyword scoring when
// offline. These response types are shared by the client and the search route,
// so they live here (no server-only imports).

export interface SearchFilters {
  status?: IncidentStatus;
  gender?: Gender;
  age_band?: AgeBand;
  language?: string;
}

export interface SearchMatch {
  incident: Incident;
  /** 0–100 relevance, or null in plain browse mode (no query). */
  score: number | null;
  reason: string;
}

export type SearchMode = "ai" | "offline" | "browse";

export interface SearchResponse {
  mode: SearchMode;
  /** Was the wider internet reachable for AI matching? */
  online: boolean;
  note?: string;
  results: SearchMatch[];
}

export const AGE_BANDS: { value: AgeBand; label: string }[] = [
  { value: "INFANT_0_2", label: "Infant (0–2)" },
  { value: "CHILD_3_12", label: "Child (3–12)" },
  { value: "TEEN_13_17", label: "Teen (13–17)" },
  { value: "ADULT_18_59", label: "Adult (18–59)" },
  { value: "SENIOR_60_PLUS", label: "Senior (60+)" },
];

export const GENDERS: { value: Gender; label: string }[] = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
  { value: "UNKNOWN", label: "Prefer not to say" },
];

// Tap-to-add chips so a distressed user can describe attire quickly without typing.
export const CLOTHING_CHIPS = [
  "Orange kurta",
  "White dhoti",
  "Saree",
  "Blue shirt",
  "Red dupatta",
  "Saffron robe",
  "Salwar kameez",
  "Jeans",
  "Sweater / shawl",
  "Cap / turban",
];

export const FEATURE_CHIPS = [
  "Spectacles",
  "Walking stick",
  "Wheelchair",
  "Grey/white hair",
  "Bald",
  "Beard",
  "Tall",
  "Short",
  "Tilak on forehead",
  "Carrying a bag",
];

export const LANGUAGES = [
  "Hindi",
  "English",
  "Marathi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Gujarati",
  "Punjabi",
  "Kannada",
  "Malayalam",
  "Odia",
  "Other",
];
