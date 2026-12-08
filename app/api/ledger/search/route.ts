/**
 * Ledger Search API
 * 
 * GET /api/ledger/search?q=query
 * 
 * Searches for public members by name/handle.
 */

import { NextResponse } from "next/server";
import { searchLedger } from "@/lib/ledger/queries";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || "";

    if (query.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const results = await searchLedger(query, 10);

    return NextResponse.json(
      { results },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    console.error("Ledger search error:", error);
    return NextResponse.json(
      { error: "Internal server error", results: [] },
      { status: 500 }
    );
  }
}
