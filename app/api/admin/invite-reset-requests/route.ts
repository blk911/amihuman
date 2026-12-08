// app/api/admin/invite-reset-requests/route.ts
// Admin: list and manage invite reset requests

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

const isAdmin = (role: string) => role === "founder" || role === "admin";

// GET — list all pending reset requests (for admin panel)
export async function GET(req: NextRequest) {
  return withApiTrace(req, "/api/admin/invite-reset-requests", async () => {
    try {
      const user = await requireAuth();
      if (!isAdmin(user.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const requests = await prisma.inviteResetRequest.findMany({
        where: { status: "PENDING" },
        include: {
          invite: {
            select: {
              id: true,
              recipientEmail: true,
              status: true,
              attempts: true,
              maxAttempts: true,
              createdAt: true,
              expiresAt: true,
            },
          },
          requester: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      return NextResponse.json({ requests });
    } catch (err: unknown) {
      const e = err as { message?: string };
      if (e.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
      console.error("[admin/invite-reset-requests GET]", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  });
}
