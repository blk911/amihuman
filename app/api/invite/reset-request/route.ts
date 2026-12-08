// app/api/invite/reset-request/route.ts
// Member-initiated reset request for a locked invite (3 wrong name guesses)

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";

const RESET_COOLDOWN_DAYS = 30;

const createSchema = z.object({
  inviteId: z.string().cuid(),
});

// GET — list reset requests for current user's invites + check cooldown
export async function GET(req: NextRequest) {
  return withApiTrace(req, "/api/invite/reset-request", async () => {
    try {
      const user = await requireAuth();

      // Get reset requests for invites sent by this user
      const requests = await prisma.inviteResetRequest.findMany({
        where: { invite: { senderId: user.id } },
        include: {
          invite: {
            select: {
              id: true,
              recipientEmail: true,
              status: true,
              attempts: true,
              maxAttempts: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      // Check if user has an approved reset in the last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - RESET_COOLDOWN_DAYS);

      const recentApproved = await prisma.inviteResetRequest.findFirst({
        where: {
          requesterId: user.id,
          status: "APPROVED",
          decidedAt: { gte: thirtyDaysAgo },
        },
        orderBy: { decidedAt: "desc" },
      });

      let nextResetAvailable: string | null = null;
      if (recentApproved?.decidedAt) {
        const nextDate = new Date(recentApproved.decidedAt);
        nextDate.setDate(nextDate.getDate() + RESET_COOLDOWN_DAYS);
        nextResetAvailable = nextDate.toISOString();
      }

      return NextResponse.json({
        requests,
        canRequestReset: !recentApproved,
        nextResetAvailable,
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      if (e.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
      console.error("[invite/reset-request GET]", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  });
}

// POST — create a reset request for a locked invite
export async function POST(req: NextRequest) {
  return withApiTrace(req, "/api/invite/reset-request", async () => {
    try {
      const user = await requireAuth();
      const body = await req.json();
      const parsed = createSchema.safeParse(body);

      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
      }

      const { inviteId } = parsed.data;

      // Verify the invite exists and is owned by this user
      const invite = await prisma.invite.findUnique({
        where: { id: inviteId },
      });

      if (!invite) {
        return NextResponse.json({ error: "Invite not found" }, { status: 404 });
      }

      if (invite.senderId !== user.id) {
        return NextResponse.json({ error: "You can only request resets for your own invites" }, { status: 403 });
      }

      // Check if the invite is actually locked (EXPIRED with attempts >= maxAttempts)
      if (invite.status !== "EXPIRED" || invite.attempts < invite.maxAttempts) {
        return NextResponse.json(
          { error: "Only invites locked due to failed name guesses can be reset" },
          { status: 400 }
        );
      }

      // Check if there's already a pending request for this invite
      const existingPending = await prisma.inviteResetRequest.findFirst({
        where: { inviteId, status: "PENDING" },
      });

      if (existingPending) {
        return NextResponse.json(
          { error: "A reset request is already pending for this invite" },
          { status: 409 }
        );
      }

      // Check 30-day cooldown
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - RESET_COOLDOWN_DAYS);

      const recentApproved = await prisma.inviteResetRequest.findFirst({
        where: {
          requesterId: user.id,
          status: "APPROVED",
          decidedAt: { gte: thirtyDaysAgo },
        },
      });

      if (recentApproved) {
        const nextDate = new Date(recentApproved.decidedAt!);
        nextDate.setDate(nextDate.getDate() + RESET_COOLDOWN_DAYS);
        return NextResponse.json(
          {
            error: "You can only have 1 approved reset per 30 days",
            nextResetAvailable: nextDate.toISOString(),
          },
          { status: 429 }
        );
      }

      // Create the reset request
      const resetRequest = await prisma.inviteResetRequest.create({
        data: {
          inviteId,
          requesterId: user.id,
          status: "PENDING",
        },
      });

      return NextResponse.json({
        success: true,
        resetRequest: {
          id: resetRequest.id,
          status: resetRequest.status,
          createdAt: resetRequest.createdAt,
        },
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      if (e.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
      console.error("[invite/reset-request POST]", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  });
}
