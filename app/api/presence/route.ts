import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { onlineAmong } from "@/lib/presence/store";
import { presenceIdsVisibleTo } from "@/lib/presence/visible-ids";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const raw = req.nextUrl.searchParams.get("ids") ?? "";
    const requested = raw.split(",").map((id) => id.trim()).filter(Boolean).slice(0, 80);
    const visible = await presenceIdsVisibleTo(user.id, requested);
    const online = await onlineAmong(visible);
    const result: Record<string, boolean> = {};
    for (const id of requested) {
      result[id] = online.has(id);
    }
    return NextResponse.json({ online: result });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
