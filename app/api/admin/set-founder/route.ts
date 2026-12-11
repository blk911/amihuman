// app/api/admin/set-founder/route.ts
// Admin-only: set/unset the isFounder flag on a user (shows "Founder" on ledger instead of "invited by")

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

const isAdmin = (role: string) => role === "founder" || role === "admin";

const schema = z.object({
  userId: z.string().uuid(),
  isFounder: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  return withApiTrace(req, "/api/admin/set-founder", async (req: NextRequest) => {
    const actor = await getCurrentUser();
    if (!actor || !isAdmin(actor.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "userId (UUID) and isFounder (boolean) required" },
        { status: 400 }
      );
    }

    const { userId, isFounder } = parsed.data;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isFounder },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        isFounder: true,
      },
    });

    return NextResponse.json({
      success: true,
      user: updated,
    });
  });
}
