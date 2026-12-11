/**
 * Stable key for a governed direct conversation between two users.
 * Sorts IDs so A/B and B/A resolve to the same key (matches legacy `directThreadKey`).
 */
export function makeDirectConversationKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(",");
}

type DirectPeerConversation = {
  kind: string;
  directKey: string | null;
  participants?: Array<{ userId: string; status?: string }>;
};

function peerIsActive(status: string | undefined): boolean {
  return status == null || status === "ACTIVE";
}

/**
 * True when this row is a 1:1 with `peerUserId`.
 * Matches the canonical directKey first, then an active participant — legacy
 * chats can exist without the key the contact list looked up.
 */
export function directConversationMatchesPeer(
  conv: DirectPeerConversation,
  currentUserId: string,
  peerUserId: string,
): boolean {
  if (conv.kind !== "DIRECT" || !peerUserId || peerUserId === currentUserId) return false;
  if (conv.directKey && conv.directKey === makeDirectConversationKey(currentUserId, peerUserId)) {
    return true;
  }
  return (conv.participants ?? []).some(
    (p) => p.userId === peerUserId && peerIsActive(p.status),
  );
}

/** The other person in a direct chat, when the row identifies them. */
export function directPeerUserId(
  conv: DirectPeerConversation,
  currentUserId: string,
): string | null {
  if (conv.kind !== "DIRECT") return null;
  const other = conv.participants?.find(
    (p) => p.userId !== currentUserId && peerIsActive(p.status),
  );
  if (other?.userId) return other.userId;
  if (!conv.directKey) return null;
  const parts = conv.directKey.split(",");
  if (parts.length !== 2 || !parts.includes(currentUserId)) return null;
  return parts.find((id) => id && id !== currentUserId) ?? null;
}

/** Resolve a governed direct conversation from a loaded list (client-safe). */
export function findDirectConversationByPeer<T extends DirectPeerConversation>(
  conversations: T[],
  currentUserId: string,
  peerUserId: string,
): T | null {
  const key = makeDirectConversationKey(currentUserId, peerUserId);
  const byKey = conversations.find((c) => c.kind === "DIRECT" && c.directKey === key);
  if (byKey) return byKey;
  return (
    conversations.find((c) => directConversationMatchesPeer(c, currentUserId, peerUserId)) ??
    null
  );
}
