import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { ConnectError, removeFriendship } from "@/lib/profile/connect";

type Context = { params: { userId: string } };

export async function DELETE(_req: Request, { params }: Context) {
  try {
    const user = await requireAuth();
    await removeFriendship(user.id, params.userId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ConnectError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
