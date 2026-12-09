// app/api/invite/[token]/route.ts

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import {
  getInviteByToken,
  verifyIdentityChallenge,
  getInProcessInviteByToken,
  isInProcessExpired,
  IN_PROCESS_RESUME_WINDOW_DAYS,
} from "@/lib/invite";
import { prisma } from "@/lib/db/prisma";
import {
  requiresDateOfBirthAtRegister,
  isMinorInviteIntent,
  isAdultChildInviteIntent,
} from "@/types/aihsafe/invite-intent";
import { resolveInviteIntentFromRow } from "@/lib/aihsafe/invites/invite-fields";
import { z } from "zod";

// GET /api/invite/[token] — get invite info (shows sender photo, no name)
export async function GET(_req: NextRequest, routeCtx: { params: { token: string } }) {
  return withApiTrace(_req, "/api/invite/[token]", async (_req: NextRequest, routeCtx) => {
const { params } = routeCtx;

  const forRegister = _req.nextUrl.searchParams.get("forRegister") === "1";
  if (forRegister) {
    const row = await prisma.invite.findUnique({
      where: { token: params.token },
      include: { sender: true },
    });
    if (!row || row.status !== "ACCEPTED") {
      return NextResponse.json({ error: "Invite not found or not ready for registration" }, { status: 404 });
    }
    // Check resume window expiry
    if (isInProcessExpired(row)) {
      await prisma.invite.update({
        where: { id: row.id },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json({
        error: `Your registration link has expired. The link was valid for ${IN_PROCESS_RESUME_WINDOW_DAYS} days after verifying your identity. Please ask the person who invited you to send a new invite.`,
      }, { status: 410 });
    }
    const intent = resolveInviteIntentFromRow(row);
    return NextResponse.json({
      inviteId: row.id,
      recipientEmail: row.recipientEmail,
      inviteIntent: intent,
      requiresDateOfBirth: requiresDateOfBirthAtRegister(intent),
      isMinorInvite: isMinorInviteIntent(intent),
      isAdultChildInvite: isAdultChildInviteIntent(intent),
    });
  }

  // First check if this is an in-process invite (ACCEPTED, within resume window)
  const inProcessInvite = await getInProcessInviteByToken(params.token);
  if (inProcessInvite) {
    // Skip welcome/challenge, send straight to registration
    return NextResponse.json({
      inviteId: inProcessInvite.id,
      recipientEmail: inProcessInvite.recipientEmail,
      status: "in_process",
      redirectToRegister: true,
    });
  }

  // Check for PENDING invite (normal challenge flow)
  const invite = await getInviteByToken(params.token);

  if (!invite) {
    return NextResponse.json({ error: "Invite not found or expired" }, { status: 404 });
  }

  // Return sender photo but NOT their name — that's the challenge
  return NextResponse.json({
    inviteId: invite.id,
    recipientEmail: invite.recipientEmail,
    senderPhotoUrl: invite.sender.photoUrl,
    expiresAt: invite.expiresAt,
    attemptsLeft: invite.maxAttempts - invite.attempts,
  });
  }, routeCtx);
}

const verifySchema = z.object({
  guessedName: z.string().min(1, "Please enter a name"),
});

// POST /api/invite/[token] — submit name guess
export async function POST(req: NextRequest, routeCtx: { params: { token: string } }) {
  return withApiTrace(req, "/api/invite/[token]", async (req: NextRequest, routeCtx) => {
const { params } = routeCtx;

  try {
    const body = await req.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const result = await verifyIdentityChallenge(params.token, parsed.data.guessedName);

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: "Identity confirmed! Proceed to register your account.",
        token: params.token, // passed to /register
      });
    }

    return NextResponse.json(
      {
        success: false,
        reason: result.reason,
        attemptsLeft: result.attemptsLeft,
        message:
          result.reason === "expired"
            ? "Too many wrong attempts. This invite has expired."
            : result.reason === "wrong_name"
              ? `That doesn't match. ${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? "" : "s"} remaining.`
              : "Invite not found or expired.",
      },
      { status: 200 } // 200 so the client can handle gracefully
    );
  } catch (err) {
    console.error("[invite/verify]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  }, routeCtx);
}
