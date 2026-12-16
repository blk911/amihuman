// app/api/admin/set-handle/route.ts
// Admin-only: set a custom handle for a user (for ledger URLs like /ledger/blk911)

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

const isAdmin = (role: string) => role === "founder" || role === "admin";

const schema = z.object({
  userId: z.string().uuid(),
  handle: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/i, "Handle must be alphanumeric with hyphens only"),
});

export async function PATCH(req: NextRequest) {
  return withApiTrace(req, "/api/admin/set-handle", async (req: NextRequest) => {
    const actor = await getCurrentUser();
    if (!actor || !isAdmin(actor.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "userId (UUID) and handle (2-50 chars, alphanumeric/hyphens) required" },
        { status: 400 }
      );
    }

    const { userId, handle } = parsed.data;
    const normalizedHandle = handle.toLowerCase();

    // Check if handle is already taken by another user
    const existing = await prisma.user.findFirst({
      where: {
        handle: { equals: normalizedHandle, mode: "insensitive" },
        id: { not: userId },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Handle "${normalizedHandle}" is already taken` },
        { status: 409 }
      );
    }

    // Update the user's handle
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { handle: normalizedHandle },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        handle: true,
      },
    });

    return NextResponse.json({
      success: true,
      user: updated,
      ledgerUrl: `/ledger/${normalizedHandle}`,
    });
  });
}
