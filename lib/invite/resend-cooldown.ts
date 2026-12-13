/** 60 minutes between successful sends of the same invite. Client-safe. */

export const INVITE_RESEND_COOLDOWN_MS = 60 * 60 * 1000;

export function inviteEffectiveSentAt(invite: {
  lastSentAt?: string | Date | null;
  createdAt?: string | Date | null;
  sendCount?: number | null;
}): Date | null {
  if (invite.lastSentAt) {
    const stamped = new Date(invite.lastSentAt);
    if (!Number.isNaN(stamped.getTime())) return stamped;
  }
  if ((invite.sendCount ?? 0) >= 1 && invite.createdAt) {
    const created = new Date(invite.createdAt);
    if (!Number.isNaN(created.getTime())) return created;
  }
  return null;
}

/** Milliseconds until Resend is allowed again. 0 means it is allowed now. */
export function inviteResendWaitMs(invite: {
  lastSentAt?: string | Date | null;
  createdAt?: string | Date | null;
  sendCount?: number | null;
}): number {
  const sentAt = inviteEffectiveSentAt(invite);
  if (!sentAt) return 0;
  return Math.max(0, INVITE_RESEND_COOLDOWN_MS - (Date.now() - sentAt.getTime()));
}

export function inviteResendWaitMinutes(waitMs: number): number {
  if (waitMs <= 0) return 0;
  return Math.max(1, Math.ceil(waitMs / 60_000));
}
