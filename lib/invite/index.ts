// lib/invite/index.ts
// Invite token creation, identity challenge verification (fuzzy name match)

import { prisma } from "@/lib/db/prisma";
import Fuse from "fuse.js";
import { v4 as uuidv4 } from "uuid";
import type { Invite, User } from "@prisma/client";
import type { InviteIntentCreateFields } from "@/lib/aihsafe/invites/invite-fields";
import { inviteResendWaitMinutes, inviteResendWaitMs } from "@/lib/invite/resend-cooldown";

export class InviteResendTooSoonError extends Error {
  readonly minutesLeft: number;

  constructor(minutesLeft: number) {
    super(`Just sent. You can resend this invite in ${minutesLeft} min.`);
    this.name = "InviteResendTooSoonError";
    this.minutesLeft = minutesLeft;
  }
}

const INVITE_EXPIRES_DAYS = 7;
const MAX_ATTEMPTS = 3;

/** After passing the name challenge, the registration link stays valid for this many days */
export const IN_PROCESS_RESUME_WINDOW_DAYS = 5;

/** Lowercase + trim — Postgres `User.email` unique is case-sensitive; app treats addresses case-insensitively (see login). */
export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

// ─── Create an invite ────────────────────────────────────────
export async function createInvite(
  sender: User,
  recipientEmail: string,
  relationship?: string,
  intentFields?: Partial<InviteIntentCreateFields>,
): Promise<Invite> {
  const normalized = normalizeInviteEmail(recipientEmail);
  const pending = await prisma.invite.findFirst({
    where: {
      senderId: sender.id,
      recipientEmail: { equals: normalized, mode: "insensitive" },
      status: "PENDING",
    },
    orderBy: { createdAt: "desc" },
  });
  const reusable =
    pending ??
    (await prisma.invite.findFirst({
      where: {
        senderId: sender.id,
        recipientEmail: { equals: normalized, mode: "insensitive" },
        status: { in: ["CANCELLED", "EXPIRED"] },
      },
      orderBy: { createdAt: "desc" },
    }));

  if (reusable) {
    const waitMs = inviteResendWaitMs(reusable);
    if (waitMs > 0) throw new InviteResendTooSoonError(inviteResendWaitMinutes(waitMs));

    const keepToken = reusable.status === "PENDING";
    return prisma.invite.update({
      where: { id: reusable.id },
      data: {
        recipientEmail: normalized,
        status: "PENDING",
        attempts: 0,
        expiresAt: new Date(Date.now() + INVITE_EXPIRES_DAYS * 86_400_000),
        relationship: relationship ?? reusable.relationship,
        ...(keepToken ? {} : { token: uuidv4() }),
        ...(intentFields
          ? {
              inviteIntent:        intentFields.inviteIntent ?? null,
              relationshipKind:    intentFields.relationshipKind ?? null,
              inviteeAgeBracket:   intentFields.inviteeAgeBracket ?? null,
              stewardDeclaration:  intentFields.stewardDeclaration ?? false,
              sponsorUserId:       intentFields.sponsorUserId ?? sender.id,
              stewardUserId:       intentFields.stewardUserId ?? null,
              targetTrustUnitId:   intentFields.targetTrustUnitId ?? null,
              targetFamilyUnitId:  intentFields.targetFamilyUnitId ?? null,
            }
          : {}),
      },
    });
  }

  return prisma.invite.create({
    data: {
      senderId: sender.id,
      recipientEmail: normalized,
      relationship: relationship || null,
      token: uuidv4(),
      sendCount: 0,
      expiresAt: new Date(Date.now() + INVITE_EXPIRES_DAYS * 86_400_000),
      ...(intentFields
        ? {
            inviteIntent:       intentFields.inviteIntent ?? null,
            relationshipKind:   intentFields.relationshipKind ?? null,
            inviteeAgeBracket:  intentFields.inviteeAgeBracket ?? null,
            stewardDeclaration: intentFields.stewardDeclaration ?? false,
            sponsorUserId:      intentFields.sponsorUserId ?? sender.id,
            stewardUserId:        intentFields.stewardUserId ?? null,
            targetTrustUnitId:    intentFields.targetTrustUnitId ?? null,
            targetFamilyUnitId:   intentFields.targetFamilyUnitId ?? null,
          }
        : {}),
    },
  });
}

/** Call only after the invite email was accepted by the provider. */
export async function recordInviteSend(inviteId: string): Promise<void> {
  await prisma.invite.update({
    where: { id: inviteId },
    data: {
      sendCount: { increment: 1 },
      lastSentAt: new Date(),
    },
  });
}

// ─── Fetch a valid invite by token ───────────────────────────
export async function getInviteByToken(
  token: string
): Promise<(Invite & { sender: User }) | null> {
  const invite = await prisma.invite.findUnique({
    where: { token },
    include: { sender: true },
  });

  if (!invite) return null;
  if (invite.status !== "PENDING") return null;
  if (invite.expiresAt < new Date()) {
    // Auto-expire
    await prisma.invite.update({ where: { id: invite.id }, data: { status: "EXPIRED" } });
    return null;
  }

  return invite;
}

// ─── Verify the identity challenge ───────────────────────────
export type VerifyResult =
  | { success: true; invite: Invite }
  | { success: false; reason: "wrong_name" | "expired" | "not_found"; attemptsLeft: number };

export async function verifyIdentityChallenge(
  token: string,
  guessedName: string
): Promise<VerifyResult> {
  const record = await getInviteByToken(token);

  if (!record) {
    return { success: false, reason: "not_found", attemptsLeft: 0 };
  }

  const sender = record.sender;
  const fullName = `${sender.firstName} ${sender.lastName}`;

  // Fuzzy match: compare guess against firstName, lastName, full name
  const candidates = [
    sender.firstName,
    sender.lastName,
    fullName,
    `${sender.lastName} ${sender.firstName}`, // reversed
  ];

  const fuse = new Fuse(candidates, { threshold: 0.35, includeScore: true });
  const results = fuse.search(guessedName.trim());
  const matched = results.length > 0 && (results[0].score ?? 1) < 0.35;

  if (matched) {
    // Mark as accepted
    const updated = await prisma.invite.update({
      where: { id: record.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    return { success: true, invite: updated };
  }

  // Wrong guess — increment attempts
  const updated = await prisma.invite.update({
    where: { id: record.id },
    data: {
      attempts: { increment: 1 },
      status: record.attempts + 1 >= MAX_ATTEMPTS ? "EXPIRED" : "PENDING",
    },
  });

  const attemptsLeft = Math.max(0, MAX_ATTEMPTS - updated.attempts);

  if (updated.status === "EXPIRED") {
    return { success: false, reason: "expired", attemptsLeft: 0 };
  }

  return { success: false, reason: "wrong_name", attemptsLeft };
}

// ─── In-process invite helpers ───────────────────────────────

/**
 * Check if an ACCEPTED invite has a registered user.
 * Uses recipientEmail match against User table (most reliable link).
 */
export async function hasInviteBeenRegistered(invite: Invite): Promise<boolean> {
  if (invite.status === "REGISTERED") return true;
  if (invite.status !== "ACCEPTED") return false;
  
  const user = await prisma.user.findFirst({
    where: {
      email: { equals: invite.recipientEmail, mode: "insensitive" },
    },
    select: { id: true },
  });
  return !!user;
}

/**
 * Calculate when an in-process invite's resume window expires.
 * Returns null if not ACCEPTED or no acceptedAt.
 */
export function getInProcessExpiresAt(invite: Invite): Date | null {
  if (invite.status !== "ACCEPTED" || !invite.acceptedAt) return null;
  return new Date(invite.acceptedAt.getTime() + IN_PROCESS_RESUME_WINDOW_DAYS * 86_400_000);
}

/**
 * Check if an in-process invite's resume window has expired.
 */
export function isInProcessExpired(invite: Invite): boolean {
  const expiresAt = getInProcessExpiresAt(invite);
  if (!expiresAt) return false;
  return expiresAt < new Date();
}

/**
 * Fetch an ACCEPTED invite by token for registration resume.
 * - Returns the invite if ACCEPTED and within resume window
 * - Auto-expires if past the resume window
 * - Returns null if not found, not ACCEPTED, or expired
 */
export async function getInProcessInviteByToken(
  token: string
): Promise<(Invite & { sender: User }) | null> {
  const invite = await prisma.invite.findUnique({
    where: { token },
    include: { sender: true },
  });

  if (!invite) return null;
  if (invite.status !== "ACCEPTED") return null;

  // Check if resume window has expired
  if (isInProcessExpired(invite)) {
    await prisma.invite.update({
      where: { id: invite.id },
      data: { status: "EXPIRED" },
    });
    return null;
  }

  return invite;
}
