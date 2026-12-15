import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { verifiedIds } from "@/lib/universe/view";
import { isProtectedAdminEmail } from "@/lib/profile/connect";
import { prisma } from "@/lib/db/prisma";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const ids = (req.nextUrl.searchParams.get("ids") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 80);
    const people = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, email: true },
    });
    const allowed = people.filter((person) => !isProtectedAdminEmail(person.email)).map((person) => person.id);
    if (!allowed.includes(user.id) && ids.includes(user.id) && !isProtectedAdminEmail(user.email)) {
      allowed.push(user.id);
    }
    const verified = await verifiedIds(allowed);
    const badges: Record<string, boolean> = {};
    for (const id of ids) badges[id] = verified.has(id);
    return NextResponse.json({ badges });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
