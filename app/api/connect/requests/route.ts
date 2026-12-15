import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { listIncomingRequests } from "@/lib/profile/connect";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  try {
    const user = await requireAuth();
    await prisma.reachInvite.updateMany({
      where: { status: "PENDING", expiresAt: { lt: new Date() } },
      data: { status: "EXPIRED", decidedAt: new Date() },
    });
    const [requests, reachInvites, notices] = await Promise.all([
      listIncomingRequests(user.id),
      prisma.reachInvite.findMany({
        where: { recipientId: user.id, status: "PENDING", expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { id: true, firstName: true, lastName: true, photoUrl: true, email: true } },
          bridge: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.universeNotice.findMany({
        where: { userId: user.id, readAt: null },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    const reach = reachInvites
      .filter((row) => row.sender.email.toLowerCase() !== "admin@amihuman.net")
      .map((row) => ({
        id: row.id,
        kind: "reach" as const,
        note: `Through ${row.bridge.firstName} ${row.bridge.lastName}`.trim(),
        pathLabel: "Reach invite",
        requester: {
          id: row.sender.id,
          firstName: row.sender.firstName,
          lastName: row.sender.lastName,
          photoUrl: row.sender.photoUrl,
        },
      }));
    const pending = requests.length > 0 || reach.length > 0;
    return NextResponse.json({ requests, reach, notices, pending });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
