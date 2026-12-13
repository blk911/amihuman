import { prisma } from "@/lib/db/prisma";
import { IN_PROCESS_RESUME_WINDOW_DAYS } from "./index";

/** Columns returned everywhere we list "invites I sent". Keeps dashboard /invite UI / API in sync. */
export const sentInviteListSelect = {
  id: true,
  token: true,
  recipientEmail: true,
  relationship: true,
  inviteIntent: true,
  inviteeAgeBracket: true,
  stewardDeclaration: true,
  status: true,
  attempts: true,
  maxAttempts: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  sendCount: true,
  lastSentAt: true,
  resetRequests: {
    where: { status: "PENDING" },
    select: { id: true, status: true, createdAt: true },
    take: 1,
  },
} as const;

export type SentInviteListRow = {
  id: string;
  token: string;
  recipientEmail: string;
  relationship: string | null;
  inviteIntent: string | null;
  inviteeAgeBracket: string | null;
  stewardDeclaration: boolean;
  status: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
  sendCount: number;
  lastSentAt: Date | null;
  resetRequests: Array<{ id: string; status: string; createdAt: Date }>;
};

/**
 * Single query path for "invites sent by this user" (dashboard strip + InviteClient loader +
 * GET /api/invite before enrichment).
 */
export async function listSentInvitesForSender(senderId: string, opts?: { take?: number }) {
  return prisma.invite.findMany({
    where: { senderId },
    orderBy: { createdAt: "desc" },
    ...(opts?.take != null ? { take: opts.take } : {}),
    select: sentInviteListSelect,
  });
}

/** Recipient profiles for REGISTERED invites — same enrichment GET /api/invite exposes to clients. */
export async function enrichInvitesWithRegisteredAccounts<
  T extends Pick<SentInviteListRow, "status" | "recipientEmail" | "acceptedAt">,
>(
  invites: T[],
): Promise<
  (T & {
    recipientAccount: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      status: string;
    } | null;
    /** For ACCEPTED invites: when the registration link expires */
    inProcessExpiresAt: Date | null;
    /** For ACCEPTED invites: whether a user has registered with this invite's email */
    hasRegisteredUser: boolean;
  })[]
> {
  // Get emails that need user lookup (REGISTERED or ACCEPTED)
  const lookupEmails = Array.from(
    new Set(
      invites
        .filter(
          (i) =>
            (i.status === "REGISTERED" || i.status === "ACCEPTED") &&
            typeof i.recipientEmail === "string" &&
            i.recipientEmail.trim().length > 0,
        )
        .map((i) => (i.recipientEmail as string).trim().toLowerCase()),
    ),
  );
  const recipients =
    lookupEmails.length === 0
      ? []
      : await prisma.user.findMany({
          where: {
            OR: lookupEmails.map((em) => ({
              email: { equals: em, mode: "insensitive" as const },
            })),
          },
          select: { id: true, email: true, firstName: true, lastName: true, status: true },
        });
  const emailKey = (e: string) => e.trim().toLowerCase();
  const byEmail = new Map(recipients.map((u) => [emailKey(u.email), u]));

  return invites.map((inv) => {
    const email =
      typeof inv.recipientEmail === "string" ? inv.recipientEmail : "";
    const registeredUser = byEmail.get(emailKey(email)) ?? null;
    
    // Calculate in-process expiry for ACCEPTED invites
    let inProcessExpiresAt: Date | null = null;
    if (inv.status === "ACCEPTED" && inv.acceptedAt) {
      inProcessExpiresAt = new Date(inv.acceptedAt.getTime() + IN_PROCESS_RESUME_WINDOW_DAYS * 86_400_000);
    }

    return {
      ...inv,
      recipientAccount:
        inv.status === "REGISTERED" || (inv.status === "ACCEPTED" && registeredUser)
          ? registeredUser
          : null,
      inProcessExpiresAt,
      hasRegisteredUser: !!registeredUser,
    };
  });
}

/**
 * Check if a user can request another invite reset (1 per 30 days limit)
 */
export async function canUserRequestReset(userId: string): Promise<{
  canRequest: boolean;
  nextResetAvailable: Date | null;
}> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const recentApproved = await prisma.inviteResetRequest.findFirst({
    where: {
      requesterId: userId,
      status: "APPROVED",
      decidedAt: { gte: thirtyDaysAgo },
    },
    orderBy: { decidedAt: "desc" },
  });

  if (!recentApproved?.decidedAt) {
    return { canRequest: true, nextResetAvailable: null };
  }

  const nextDate = new Date(recentApproved.decidedAt);
  nextDate.setDate(nextDate.getDate() + 30);
  return { canRequest: false, nextResetAvailable: nextDate };
}
