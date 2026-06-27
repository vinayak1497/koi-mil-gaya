import { NextResponse } from "next/server";
import { runSearch } from "@/lib/search";
import type { SearchFilters } from "@/lib/types";

export const runtime = "nodejs"; // reads SQLite + may call the Anthropic SDK
export const dynamic = "force-dynamic";

// POST /api/search — match the local incident registry against a query.
// Body: { queryText?, queryImage? (data URL), filters? }
// Always returns { mode, online, note?, results } — AI when online, local
// keyword scoring when offline, so the page works on the LAN with no internet.
export async function POST(req: Request) {
  let body: {
    queryText?: string;
    queryImage?: string | null;
    filters?: SearchFilters;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await runSearch({
      queryText: body.queryText ?? "",
      queryImage: body.queryImage ?? null,
      filters: body.filters,
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message ?? "Search failed" },
      { status: 500 }
    );
  }
}
