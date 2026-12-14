import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import {
  acceptConnectRequest,
  blockConnectRequest,
  ConnectError,
  ignoreConnectRequest,
} from "@/lib/profile/connect";

const bodySchema = z.object({
  action: z.enum(["accept", "ignore", "block"]),
});

type Context = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Choose accept, ignore, or block." }, { status: 400 });
    if (parsed.data.action === "accept") await acceptConnectRequest(user.id, params.id);
    if (parsed.data.action === "ignore") await ignoreConnectRequest(user.id, params.id);
    if (parsed.data.action === "block") await blockConnectRequest(user.id, params.id);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ConnectError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
