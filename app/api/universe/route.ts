import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { loadUniverse } from "@/lib/universe/view";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const hub = req.nextUrl.searchParams.get("hub") || user.id;
    const view = await loadUniverse(user.id, hub);
    if (!view) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (view.tooFar) return NextResponse.json({ error: "That universe is out of reach." }, { status: 403 });
    return NextResponse.json(view);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
