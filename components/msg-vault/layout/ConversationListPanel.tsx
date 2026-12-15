"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { MsgVaultTabId } from "@/components/msg-vault/MsgVaultTabs";
import { ConversationListRow } from "@/components/msg-vault/layout/ConversationListRow";
import {
  CommunicationListEmpty,
  CommunicationListHeader,
  CommunicationListNewAction,
  CommunicationListPane,
  CommunicationListScroll,
} from "@/components/ui/msg-vault";
import {
  ThreadSelectorRow as UiThreadSelectorRow,
  ThreadSelectorRowLabel,
  ThreadUnreadDot,
} from "@/components/ui/thread";
import { conversationUnreadCount } from "@/components/vault/conversation-unread";
import {
  contactsWithoutExistingDirectChat,
  conversationLabel,
  formatRelativeTime,
} from "@/lib/msg-vault/display";
import { noticeRequiresAction } from "@/lib/msg-vault/context/rail";
import type { AllowedChatContact, VaultNoticeItem } from "@/lib/msg-vault/api-client";
import { RequestsInbox } from "@/components/msg-vault/RequestsInbox";
import type { MsgConversationDTO } from "@/types/msg-vault";
import { MSG_VAULT } from "@/lib/product/communication-copy";
import { MsgNoticeStatus } from "@/types/msg-vault";

function sortByActivity(conversations: MsgConversationDTO[]): MsgConversationDTO[] {
  return [...conversations].sort((a, b) => {
    const ta = new Date(a.lastMessageAt ?? a.updatedAt).getTime();
    const tb = new Date(b.lastMessageAt ?? b.updatedAt).getTime();
    return tb - ta;
  });
}

function otherParticipant(conv: MsgConversationDTO, currentUserId: string) {
  return conv.participants?.find((p) => p.userId !== currentUserId && p.status === "ACTIVE");
}

export function ConversationListPanel({
  filter,
  currentUserId,
  directConversations,
  archivedDirectConversations = [],
  threadConversations,
  contacts,
  notices,
  selectedConversationId,
  selectedNoticeId,
  loading,
  onlineUserIds,
  verifiedUserIds,
  onSelectConversation,
  onOpenContact,
  onSelectNotice,
  onStartChat,
  onRequestCount,
}: {
  filter: MsgVaultTabId;
  currentUserId: string;
  directConversations: MsgConversationDTO[];
  archivedDirectConversations?: MsgConversationDTO[];
  threadConversations: MsgConversationDTO[];
  contacts: AllowedChatContact[];
  notices: VaultNoticeItem[];
  selectedConversationId: string | null;
  selectedNoticeId: string | null;
  loading?: boolean;
  onlineUserIds?: ReadonlySet<string>;
  verifiedUserIds?: ReadonlySet<string>;
  onSelectConversation: (id: string) => void;
  onOpenContact: (userId: string, existingConversationId: string | null) => void;
  onSelectNotice: (id: string) => void;
  onStartChat: () => void;
  onRequestCount?: (count: number) => void;
}) {
  const header =
    filter === "chats" ? "Chats" : filter === "threads" ? "Threads" : filter === "requests" ? "Requests" : "Notices";

  return (
    <CommunicationListPane>
      <CommunicationListHeader>
        <span className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
          {header}
        </span>
        {filter === "chats" ? (
          <CommunicationListNewAction type="button" onClick={onStartChat}>
            New
          </CommunicationListNewAction>
        ) : null}
      </CommunicationListHeader>

      <CommunicationListScroll>
        {loading ? (
          <CommunicationListEmpty>Loading…</CommunicationListEmpty>
        ) : filter === "chats" ? (
          <>
            <ChatsList
              conversations={sortByActivity(directConversations)}
              archivedConversations={sortByActivity(archivedDirectConversations)}
              contacts={contacts}
              currentUserId={currentUserId}
              onlineUserIds={onlineUserIds}
              verifiedUserIds={verifiedUserIds}
              selectedConversationId={selectedConversationId}
              onSelectConversation={onSelectConversation}
              onOpenContact={onOpenContact}
            />
            <ArchivedChatsSection
              conversations={sortByActivity(archivedDirectConversations)}
              currentUserId={currentUserId}
              onlineUserIds={onlineUserIds}
              verifiedUserIds={verifiedUserIds}
              selectedConversationId={selectedConversationId}
              onSelect={onSelectConversation}
            />
          </>
        ) : filter === "threads" ? (
          <ThreadsList
            conversations={sortByActivity(threadConversations)}
            currentUserId={currentUserId}
            selectedConversationId={selectedConversationId}
            onSelect={onSelectConversation}
          />
        ) : filter === "requests" ? (
          <RequestsInbox onCount={onRequestCount} />
        ) : (
          <NoticesList
            notices={notices}
            selectedNoticeId={selectedNoticeId}
            onSelect={onSelectNotice}
          />
        )}
      </CommunicationListScroll>
    </CommunicationListPane>
  );
}

function ChatsList({
  conversations,
  archivedConversations = [],
  contacts,
  currentUserId,
  onlineUserIds,
  verifiedUserIds,
  selectedConversationId,
  onSelectConversation,
  onOpenContact,
}: {
  conversations: MsgConversationDTO[];
  archivedConversations?: MsgConversationDTO[];
  contacts: AllowedChatContact[];
  currentUserId: string;
  onlineUserIds?: ReadonlySet<string>;
  verifiedUserIds?: ReadonlySet<string>;
  selectedConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onOpenContact: (userId: string, existingConversationId: string | null) => void;
}) {
  const contactOnly = contactsWithoutExistingDirectChat(
    contacts,
    [...conversations, ...archivedConversations],
    currentUserId,
  );

  if (conversations.length === 0 && contactOnly.length === 0) {
    return <CommunicationListEmpty>{MSG_VAULT.emptyChats}</CommunicationListEmpty>;
  }

  return (
    <>
      {conversations.map((conv) => {
        const other = otherParticipant(conv, currentUserId);
        const user = other?.user;
        const label = conversationLabel(conv, currentUserId);
        const firstName = user?.firstName ?? label.split(" ")[0] ?? "?";
        const lastName = user?.lastName ?? label.split(" ").slice(1).join(" ") ?? "";
        const preview = conv.lastMessageAt
          ? formatRelativeTime(conv.lastMessageAt)
          : "No messages yet";
        return (
          <ConversationListRow
            key={conv.id}
            title={label}
            preview={preview}
            firstName={firstName}
            lastName={lastName}
            photoUrl={user?.photoUrl ?? null}
            online={Boolean(other?.userId && onlineUserIds?.has(other.userId))}
            verified={Boolean(other?.userId && verifiedUserIds?.has(other.userId))}
            active={conv.id === selectedConversationId}
            unread={conversationUnreadCount(conv, currentUserId)}
            onClick={() => onSelectConversation(conv.id)}
          />
        );
      })}
      {contactOnly.map((c) => (
        <ConversationListRow
          key={c.userId}
          title={`${c.firstName} ${c.lastName}`.trim()}
          preview={MSG_VAULT.startChatPreview}
          firstName={c.firstName}
          lastName={c.lastName}
          photoUrl={c.photoUrl}
          online={onlineUserIds?.has(c.userId) ?? false}
          verified={verifiedUserIds?.has(c.userId) ?? false}
          active={false}
          unread={0}
          onClick={() => onOpenContact(c.userId, c.existingConversationId)}
        />
      ))}
    </>
  );
}

function formatArchiveActivity(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function ArchivedChatsSection({
  conversations,
  currentUserId,
  onlineUserIds,
  verifiedUserIds,
  selectedConversationId,
  onSelect,
}: {
  conversations: MsgConversationDTO[];
  currentUserId: string;
  onlineUserIds?: ReadonlySet<string>;
  verifiedUserIds?: ReadonlySet<string>;
  selectedConversationId: string | null;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (conversations.length === 0) return null;

  return (
    <div className="mt-1 shrink-0 border-t border-stone-100 pt-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent px-2.5 py-1.5 text-left font-inherit text-[10px] font-bold uppercase tracking-wide text-stone-400 hover:text-stone-600"
      >
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        {MSG_VAULT.archivedSection} ({conversations.length})
      </button>
      {expanded ? (
        <div className="pb-1">
          {conversations.map((conv) => {
            const other = otherParticipant(conv, currentUserId);
            const user = other?.user;
            const label = conversationLabel(conv, currentUserId);
            const firstName = user?.firstName ?? label.split(" ")[0] ?? "?";
            const lastName = user?.lastName ?? label.split(" ").slice(1).join(" ") ?? "";
            const when = formatArchiveActivity(conv.lastMessageAt ?? conv.updatedAt);
            return (
              <ConversationListRow
                key={conv.id}
                title={label}
                preview={when || "…"}
                firstName={firstName}
                lastName={lastName}
                photoUrl={user?.photoUrl ?? null}
                online={Boolean(other?.userId && onlineUserIds?.has(other.userId))}
                verified={Boolean(other?.userId && verifiedUserIds?.has(other.userId))}
                active={conv.id === selectedConversationId}
                unread={0}
                onClick={() => onSelect(conv.id)}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function ThreadsList({
  conversations,
  currentUserId,
  selectedConversationId,
  onSelect,
}: {
  conversations: MsgConversationDTO[];
  currentUserId: string;
  selectedConversationId: string | null;
  onSelect: (id: string) => void;
}) {
  if (conversations.length === 0) {
    return <CommunicationListEmpty>{MSG_VAULT.emptyThreads}</CommunicationListEmpty>;
  }

  return (
    <>
      {conversations.map((conv) => {
        const label = conversationLabel(conv, currentUserId);
        const preview = conv.lastMessageAt
          ? formatRelativeTime(conv.lastMessageAt)
          : "No messages yet";
        return (
          <ConversationListRow
            key={conv.id}
            title={label}
            preview={preview}
            firstName={label.split(" ")[0] ?? "Thread"}
            lastName={label.split(" ").slice(1).join(" ") ?? ""}
            photoUrl={null}
            active={conv.id === selectedConversationId}
            unread={conversationUnreadCount(conv, currentUserId)}
            onClick={() => onSelect(conv.id)}
          />
        );
      })}
    </>
  );
}

function NoticesList({
  notices,
  selectedNoticeId,
  onSelect,
}: {
  notices: VaultNoticeItem[];
  selectedNoticeId: string | null;
  onSelect: (id: string) => void;
}) {
  if (notices.length === 0) {
    return <CommunicationListEmpty>{MSG_VAULT.emptyNotices}</CommunicationListEmpty>;
  }

  return (
    <>
      {notices.map((n) => {
        const unread = n.status === MsgNoticeStatus.UNREAD;
        const action = noticeRequiresAction(n.kind);
        const preview = action ? "Action needed" : formatRelativeTime(n.createdAt);
        return (
          <UiThreadSelectorRow
            key={n.id}
            type="button"
            onClick={() => onSelect(n.id)}
            active={n.id === selectedNoticeId}
            compact
            className="!mx-0 !rounded-lg !px-2.5 !py-2"
            title={n.title}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">
              !
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[13px] font-semibold text-stone-900">
                {unread && <ThreadUnreadDot className="mr-1 inline-block" />}
                {n.title}
              </span>
              <span className="block truncate text-[11px] text-stone-500">{preview}</span>
            </span>
            <ThreadSelectorRowLabel className="!flex-none text-[10px] text-stone-400">
              {formatRelativeTime(n.createdAt)}
            </ThreadSelectorRowLabel>
          </UiThreadSelectorRow>
        );
      })}
    </>
  );
}
