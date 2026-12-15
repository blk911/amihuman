import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { ReachError, decideReachInvite } from "@/lib/universe/reach";

const bodySchema = z.object({ action: z.enum(["accept", "decline"]) });
type Context = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Choose accept or decline." }, { status: 400 });
    await decideReachInvite(user.id, params.id, parsed.data.action);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ReachError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
