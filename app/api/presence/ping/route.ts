import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { touchPresence } from "@/lib/presence/store";

export async function POST() {
  try {
    const user = await requireAuth();
    await touchPresence(user.id, user.role);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
