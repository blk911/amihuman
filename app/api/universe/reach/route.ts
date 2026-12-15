import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { ReachError, createReachInvite } from "@/lib/universe/reach";

const bodySchema = z.object({
  bridgeId: z.string().min(8),
  recipientId: z.string().min(8),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Choose someone to reach." }, { status: 400 });
    const id = await createReachInvite(user.id, parsed.data.bridgeId, parsed.data.recipientId);
    return NextResponse.json({ ok: true, id });
  } catch (err: unknown) {
    if (err instanceof ReachError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
