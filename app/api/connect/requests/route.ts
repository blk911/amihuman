import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { listIncomingRequests } from "@/lib/profile/connect";

export async function GET() {
  try {
    const user = await requireAuth();
    const requests = await listIncomingRequests(user.id);
    return NextResponse.json({ requests, pending: requests.length > 0 });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
