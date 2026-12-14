import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { CONNECT_NOTE_MAX, ConnectError, createConnectRequest } from "@/lib/profile/connect";

const bodySchema = z.object({
  targetId: z.string().min(8),
  note: z.string().trim().max(CONNECT_NOTE_MAX).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Add a member, and keep the note under 140 characters." }, { status: 400 });
    }
    await createConnectRequest(user.id, parsed.data.targetId, parsed.data.note?.trim() || null);
    return NextResponse.json({ ok: true, requestState: "requested" });
  } catch (err: unknown) {
    if (err instanceof ConnectError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
