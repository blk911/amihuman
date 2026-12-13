/** One Sent Invites row per recipient email. Client-safe (no Prisma). */

export type DedupeSentInvite = {
  recipientEmail: string;
  status: string;
  createdAt: string | Date;
  hasRegisteredUser?: boolean;
};

function emailKey(email: string): string {
  return email.trim().toLowerCase();
}

function sentAt(invite: DedupeSentInvite): number {
  const t = new Date(invite.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** Joined and in-process beat an open pending invite, which beats cancelled/expired history. */
export function sentInviteRank(invite: DedupeSentInvite): number {
  if (invite.status === "REGISTERED" || invite.hasRegisteredUser) return 40;
  if (invite.status === "ACCEPTED") return 30;
  if (invite.status === "PENDING") return 20;
  return 10;
}

function isBetterSentInvite(candidate: DedupeSentInvite, current: DedupeSentInvite): boolean {
  const rankDelta = sentInviteRank(candidate) - sentInviteRank(current);
  if (rankDelta !== 0) return rankDelta > 0;
  return sentAt(candidate) > sentAt(current);
}

export function dedupeSentInvites<T extends DedupeSentInvite>(invites: T[]): T[] {
  const best = new Map<string, T>();
  for (const invite of invites) {
    const key = emailKey(invite.recipientEmail);
    if (!key) continue;
    const current = best.get(key);
    if (!current || isBetterSentInvite(invite, current)) best.set(key, invite);
  }
  return Array.from(best.values()).sort((a, b) => sentAt(b) - sentAt(a));
}
