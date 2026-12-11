import type { MsgConversationDTO, MsgParticipantDTO } from "@/types/msg-vault";
import { MsgConversationKind } from "@/types/msg-vault";
import { directConversationMatchesPeer } from "@/lib/msg-vault/directKey";

export type DirectChatListContact = {
  userId: string;
  existingConversationId: string | null;
};

/**
 * Contacts who do not already have a 1:1 in the loaded chat list.
 * A person with an active (or archived) direct chat is omitted so they are
 * not also offered as a second "Start chat" row. Matching is by conversation
 * id, canonical directKey, or the other participant — not only the id the
 * contact payload happened to store.
 */
export function contactsWithoutExistingDirectChat<T extends DirectChatListContact>(
  contacts: T[],
  directConversations: MsgConversationDTO[],
  currentUserId: string,
): T[] {
  const convIds = new Set(directConversations.map((c) => c.id));
  const seen = new Set<string>();
  const open: T[] = [];
  for (const contact of contacts) {
    if (!contact.userId || seen.has(contact.userId)) continue;
    seen.add(contact.userId);
    if (contact.existingConversationId && convIds.has(contact.existingConversationId)) {
      continue;
    }
    const alreadyChatting = directConversations.some((conv) =>
      directConversationMatchesPeer(conv, currentUserId, contact.userId),
    );
    if (alreadyChatting) continue;
    open.push(contact);
  }
  return open;
}

/** Face + name pieces for the open thread header. */
export function conversationHeaderAvatar(
  conv: MsgConversationDTO,
  currentUserId: string,
): { firstName: string; lastName: string; photoUrl: string | null } {
  const others = (conv.participants ?? []).filter(
    (p) => p.userId !== currentUserId && p.status === "ACTIVE",
  );
  const label = conversationLabel(conv, currentUserId);
  const labelFirst = label.split(" ")[0] || "?";
  const labelLast = label.split(" ").slice(1).join(" ");
  const singlePeer = conv.kind === MsgConversationKind.DIRECT || others.length === 1;
  if (singlePeer) {
    const user = others[0]?.user;
    return {
      firstName: user?.firstName || labelFirst,
      lastName: user?.lastName || labelLast,
      photoUrl: user?.photoUrl ?? null,
    };
  }
  return { firstName: labelFirst, lastName: labelLast, photoUrl: null };
}

export function conversationLabel(
  conv: MsgConversationDTO,
  currentUserId: string,
): string {
  if (conv.title?.trim()) return conv.title.trim();
  if (conv.kind === MsgConversationKind.DIRECT) {
    const other = conv.participants?.find(
      (p) => p.userId !== currentUserId && p.status === "ACTIVE",
    );
    if (other?.user) {
      return `${other.user.firstName} ${other.user.lastName}`.trim();
    }
    const names = participantNames(conv.participants, currentUserId);
    if (names) return names;
    return "Direct chat";
  }
  if (conv.kind === MsgConversationKind.SPACE_THREAD) return "Space thread";
  if (conv.kind === MsgConversationKind.NOTICE_THREAD) return "Notice thread";
  return "Thread";
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function participantNames(
  participants: MsgParticipantDTO[] | undefined,
  currentUserId: string,
): string {
  if (!participants?.length) return "";
  return participants
    .filter((p) => p.userId !== currentUserId)
    .map((p) =>
      p.user ? `${p.user.firstName} ${p.user.lastName}`.trim() : "Member",
    )
    .join(", ");
}
