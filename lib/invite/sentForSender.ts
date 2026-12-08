import { prisma } from "@/lib/db/prisma";

/** Columns returned everywhere we list "invites I sent". Keeps dashboard /invite UI / API in sync. */
export const sentInviteListSelect = {
  id: true,
  token: true,
  recipientEmail: true,
  relationship: true,
  status: true,
  attempts: true,
  maxAttempts: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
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
  status: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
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
  T extends Pick<SentInviteListRow, "status" | "recipientEmail">,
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
  })[]
> {
  const regEmails = Array.from(
    new Set(
      invites
        .filter(
          (i) =>
            i.status === "REGISTERED" &&
            typeof i.recipientEmail === "string" &&
            i.recipientEmail.trim().length > 0,
        )
        .map((i) => (i.recipientEmail as string).trim().toLowerCase()),
    ),
  );
  const recipients =
    regEmails.length === 0
      ? []
      : await prisma.user.findMany({
          where: {
            OR: regEmails.map((em) => ({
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
    return {
      ...inv,
      recipientAccount:
        inv.status === "REGISTERED"
          ? (byEmail.get(emailKey(email)) ?? null)
          : null,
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
