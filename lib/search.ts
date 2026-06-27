import "server-only";

// The matching engine that powers "Find someone". It runs on the LOCAL HUB, so
// it is reachable on the LAN even with zero internet. Two strategies:
//
//   • AI mode    — when the internet is up and ANTHROPIC_API_KEY is set, Claude
//                  (vision + structured output) scores every candidate against
//                  the query photo/description.
//   • Offline    — otherwise, a local keyword scorer ranks candidates purely on
//                  their stored text (name, clothing, features, landmark…).
//
// The route always returns the same shape, so the UI is identical either way.

import Anthropic from "@anthropic-ai/sdk";
import { listIncidents } from "./sqlite";
import { isOnline } from "./sync";
import type { Incident, SearchFilters, SearchMatch } from "./types";

const MODEL = "claude-opus-4-8";
const ALLOWED_MEDIA = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

// ── Candidate selection ──────────────────────────────────────────────────
export function getCandidates(filters?: SearchFilters): Incident[] {
  let rows = listIncidents();
  if (filters?.status) rows = rows.filter((r) => r.status === filters.status);
  if (filters?.gender) rows = rows.filter((r) => r.missing_person_gender === filters.gender);
  if (filters?.age_band) rows = rows.filter((r) => r.missing_person_age_band === filters.age_band);
  if (filters?.language) rows = rows.filter((r) => r.primary_language === filters.language);
  return rows;
}

/** Everything about a person we can match text against. */
function haystack(i: Incident): string {
  return [
    i.reporter_name,
    i.primary_language,
    i.missing_person_gender,
    i.missing_person_age_band?.replace(/_/g, " "),
    i.landmark_description,
    i.clothing_description,
    i.distinguishing_features,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

// ── Offline keyword scorer ───────────────────────────────────────────────
export function offlineScore(query: string, candidates: Incident[]): SearchMatch[] {
  const terms = Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    )
  );

  const scored = candidates.map((c) => {
    const hay = haystack(c);
    const matched = terms.filter((t) => hay.includes(t));
    // Score = share of query terms found, lightly boosted for name hits.
    const base = terms.length ? matched.length / terms.length : 0;
    const nameHit = matched.some((t) => c.reporter_name?.toLowerCase().includes(t));
    const score = Math.min(100, Math.round(base * 100 + (nameHit ? 10 : 0)));
    const reason = matched.length
      ? `Local match on: ${matched.join(", ")}`
      : "No keyword overlap with the description";
    return { incident: c, score, reason };
  });

  return scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

const STOPWORDS = new Set([
  "the", "a", "an", "is", "was", "with", "and", "or", "near", "wearing", "has",
  "person", "man", "woman", "boy", "girl", "old", "year", "years", "my", "he", "she",
]);

// ── AI scorer (Claude vision + structured output) ────────────────────────
function imageBlock(dataUrl: string): Anthropic.ImageBlockParam | null {
  // data:image/jpeg;base64,XXXX  — no `s` regex flag (ES2017 target safe).
  const m = dataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,([\s\S]+)$/);
  if (!m) return null;
  const media = m[1].toLowerCase();
  if (!ALLOWED_MEDIA.includes(media as (typeof ALLOWED_MEDIA)[number])) return null;
  return {
    type: "image",
    source: { type: "base64", media_type: media as Anthropic.Base64ImageSource["media_type"], data: m[2] },
  };
}

async function aiScore(
  apiKey: string,
  queryText: string,
  queryImage: string | null,
  candidates: Incident[]
): Promise<SearchMatch[]> {
  const client = new Anthropic({ apiKey });

  // Build one user message: a text registry, each candidate's photo (labelled),
  // then the search query (text + optional photo).
  const content: Anthropic.ContentBlockParam[] = [];

  const registry = candidates
    .map((c, idx) => {
      const details = [
        `#${idx + 1} id=${c.local_id}`,
        `name=${c.reporter_name || "?"}`,
        c.missing_person_age_band && `age=${c.missing_person_age_band.replace(/_/g, " ")}`,
        c.missing_person_gender && `gender=${c.missing_person_gender}`,
        c.primary_language && `language=${c.primary_language}`,
        c.clothing_description && `wearing=${c.clothing_description}`,
        c.distinguishing_features && `features=${c.distinguishing_features}`,
        c.landmark_description && `last_seen=${c.landmark_description}`,
        `photo=${c.photo_base64 ? "attached below" : "none"}`,
      ]
        .filter(Boolean)
        .join(", ");
      return details;
    })
    .join("\n");

  content.push({
    type: "text",
    text:
      "REGISTRY OF REGISTERED PEOPLE (one per line):\n" +
      registry +
      "\n\nWhere a person has a photo, it is attached next, labelled with its id.",
  });

  for (const c of candidates) {
    if (!c.photo_base64) continue;
    const block = imageBlock(c.photo_base64);
    if (!block) continue;
    content.push({ type: "text", text: `Photo of id=${c.local_id}:` });
    content.push(block);
  }

  content.push({
    type: "text",
    text: `SEARCH QUERY — find the people most likely to be this person:\n${queryText || "(no text; match on the photo below)"}`,
  });
  if (queryImage) {
    const qb = imageBlock(queryImage);
    if (qb) {
      content.push({ type: "text", text: "Query photo:" });
      content.push(qb);
    }
  }

  const tool: Anthropic.Tool = {
    name: "report_matches",
    description:
      "Return a relevance score for EVERY candidate id against the search query. " +
      "Compare facial appearance (if photos), clothing, distinguishing features, " +
      "age, gender and last-seen context.",
    input_schema: {
      type: "object",
      properties: {
        matches: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "The candidate local_id" },
              score: { type: "number", description: "0–100 likelihood this is the searched person" },
              reason: { type: "string", description: "One short sentence justifying the score" },
            },
            required: ["id", "score", "reason"],
          },
        },
      },
      required: ["matches"],
    },
  };

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system:
      "You help reunite lost people at a massive, crowded gathering. You are given a " +
      "registry of registered people (text + photos) and a search query describing the " +
      "person being looked for. Score how likely each registry entry is the same person. " +
      "Be calibrated: only give high scores on strong photo or distinctive-feature matches; " +
      "rank confident matches first. Always return a score for every id.",
    messages: [{ role: "user", content }],
    tools: [tool],
    tool_choice: { type: "tool", name: "report_matches" },
  });

  if (msg.stop_reason === "refusal") {
    throw new Error("The AI declined to process this request.");
  }

  const toolUse = msg.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("AI returned no structured matches.");
  }

  const data = toolUse.input as { matches: { id: string; score: number; reason: string }[] };
  const byId = new Map(candidates.map((c) => [c.local_id, c]));

  return data.matches
    .map((m) => {
      const incident = byId.get(m.id);
      if (!incident) return null;
      return {
        incident,
        score: Math.max(0, Math.min(100, Math.round(m.score))),
        reason: m.reason,
      } as SearchMatch;
    })
    .filter((x): x is SearchMatch => x !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

// ── Orchestrator: pick the strategy, always degrade gracefully ───────────
export interface RunSearchInput {
  queryText: string;
  queryImage: string | null;
  filters?: SearchFilters;
}

export async function runSearch(input: RunSearchInput): Promise<{
  mode: "ai" | "offline" | "browse";
  online: boolean;
  note?: string;
  results: SearchMatch[];
}> {
  const candidates = getCandidates(input.filters);
  const hasQuery = Boolean(input.queryText.trim() || input.queryImage);

  // No query → just browse the (filtered) registry.
  if (!hasQuery) {
    return {
      mode: "browse",
      online: false,
      results: candidates.map((c) => ({ incident: c, score: null, reason: "" })),
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const online = apiKey ? await isOnline() : false;

  if (apiKey && online) {
    try {
      const results = await aiScore(apiKey, input.queryText, input.queryImage, candidates);
      return { mode: "ai", online: true, results };
    } catch (e) {
      // AI hiccup (auth, rate limit, transient network) — never leave the user
      // empty-handed; fall back to local scoring.
      const results = offlineScore(input.queryText, candidates);
      return {
        mode: "offline",
        online: true,
        note: `AI search unavailable (${(e as Error).message}). Showing local keyword matches.`,
        results,
      };
    }
  }

  // Offline path.
  if (input.queryImage && !input.queryText.trim()) {
    // Can't compare faces without internet — guide the user.
    return {
      mode: "offline",
      online: false,
      note: "Photo matching needs the internet. Add a description (clothes, features) to search offline.",
      results: candidates.map((c) => ({ incident: c, score: 0, reason: "Offline — photo not compared" })),
    };
  }

  return {
    mode: "offline",
    online: false,
    note: apiKey
      ? "Offline — matched on local descriptions only (no photo comparison)."
      : "No AI key configured — matched on local descriptions only.",
    results: offlineScore(input.queryText, candidates),
  };
}
