"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CommunicationShell } from "@/components/msg-vault/layout/CommunicationShell";
import { CommunicationStatusBar } from "@/components/msg-vault/layout/CommunicationStatusBar";
import { ConversationListPanel } from "@/components/msg-vault/layout/ConversationListPanel";
import { ConversationPanel } from "@/components/msg-vault/ConversationPanel";
import { NoticeDetailPanel } from "@/components/msg-vault/NoticeDetailPanel";
import type { MsgVaultTabId } from "@/components/msg-vault/MsgVaultTabs";
import { normalizeMsgVaultTab } from "@/components/msg-vault/MsgVaultTabs";
import { StartChatModal } from "@/components/msg-vault/StartChatModal";
import {
  fetchAllowedChatContacts,
  fetchConversationDetail,
  fetchConversations,
  fetchMessages,
  fetchNotices,
  MsgVaultApiError,
  startDirectConversation,
  type AllowedChatContact,
  type VaultNoticeItem,
} from "@/lib/msg-vault/api-client";
import { directPeerUserId, findDirectConversationByPeer } from "@/lib/msg-vault/directKey";
import type { MsgConversationDTO, MsgMessageDTO } from "@/types/msg-vault";
import { MsgConversationKind } from "@/types/msg-vault";
import { prependVaultMessage } from "@/components/vault/vault-message-order";
import { filterVisibleConversations } from "@/lib/msg-vault/conversation-display-guard";
import type { TrustUnitRowForGuard } from "@/lib/msg-vault/conversation-display-guard";

interface Props {
  currentUserId: string;
  firstName: string;
  trustUnits?: TrustUnitRowForGuard[];
}

export function MsgVaultShell({
  currentUserId,
  firstName: _firstName,
  trustUnits = [],
}: Props) {
  void _firstName;
  const searchParams = useSearchParams();
  const deepLinkPeerId = searchParams.get("peer")?.trim() || null;
  const deepLinkHandledRef = useRef(false);
  const conversationLoadSeqRef = useRef(0);

  const [tab, setTab] = useState<MsgVaultTabId>(() =>
    normalizeMsgVaultTab(searchParams.get("tab")),
  );
  const [conversations, setConversations] = useState<MsgConversationDTO[]>([]);
  const [contacts, setContacts] = useState<AllowedChatContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MsgMessageDTO[]>([]);
  const [notices, setNotices] = useState<VaultNoticeItem[]>([]);
  const [unreadNotices, setUnreadNotices] = useState(0);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingNotices, setLoadingNotices] = useState(true);
  const [error, setError] = useState("");
  const [startChatOpen, setStartChatOpen] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [verifiedUserIds, setVerifiedUserIds] = useState<Set<string>>(() => new Set());
  const [requestDot, setRequestDot] = useState(false);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    setError("");
    try {
      const items = await fetchConversations();
      setConversations(items);
    } catch (err) {
      setError(err instanceof MsgVaultApiError ? err.message : "Could not load conversations.");
    } finally {
      setLoadingConvs(false);
    }
  }, []);

  const loadNotices = useCallback(async () => {
    setLoadingNotices(true);
    try {
      const { items, unreadCount } = await fetchNotices();
      setNotices(items);
      setUnreadNotices(unreadCount);
    } catch {
      setNotices([]);
      setUnreadNotices(0);
    } finally {
      setLoadingNotices(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
    loadNotices();
    void fetch("/api/connect/requests", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { pending?: boolean } | null) => {
        if (data) setRequestDot(Boolean(data.pending));
      })
      .catch(() => null);
  }, [loadConversations, loadNotices]);

  useEffect(() => {
    let cancelled = false;
    setLoadingContacts(true);
    void (async () => {
      try {
        const list = await fetchAllowedChatContacts();
        if (!cancelled) setContacts(list);
      } catch {
        if (!cancelled) setContacts([]);
      } finally {
        if (!cancelled) setLoadingContacts(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const presenceKey = useMemo(() => {
    const ids = new Set<string>([currentUserId]);
    for (const conv of conversations) {
      for (const participant of conv.participants ?? []) {
        if (participant.userId) ids.add(participant.userId);
      }
    }
    for (const contact of contacts) {
      if (contact.userId) ids.add(contact.userId);
    }
    return Array.from(ids).sort().join(",");
  }, [conversations, contacts, currentUserId]);

  useEffect(() => {
    if (!presenceKey) return;
    let cancelled = false;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      void fetch(`/api/presence?ids=${encodeURIComponent(presenceKey)}`, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { online?: Record<string, boolean> } | null) => {
          if (cancelled || !data?.online) return;
          const next = new Set<string>();
          for (const [id, on] of Object.entries(data.online)) {
            if (on) next.add(id);
          }
          setOnlineUserIds(next);
        })
        .catch(() => null);
      void fetch(`/api/universe/badges?ids=${encodeURIComponent(presenceKey)}`, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { badges?: Record<string, boolean> } | null) => {
          if (cancelled || !data?.badges) return;
          const next = new Set<string>();
          for (const [id, on] of Object.entries(data.badges)) {
            if (on) next.add(id);
          }
          setVerifiedUserIds(next);
        })
        .catch(() => null);
    };
    load();
    const timer = window.setInterval(load, 45_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [presenceKey]);

  const visibleConversations = useMemo(
    () => filterVisibleConversations(conversations, currentUserId, trustUnits),
    [conversations, currentUserId, trustUnits],
  );

  const allDirectConversations = useMemo(
    () => visibleConversations.filter((c) => c.kind === MsgConversationKind.DIRECT),
    [visibleConversations],
  );

  const directConversations = useMemo(
    () => allDirectConversations.filter((c) => !c.archivedForViewer),
    [allDirectConversations],
  );

  const archivedDirectConversations = useMemo(
    () => allDirectConversations.filter((c) => c.archivedForViewer),
    [allDirectConversations],
  );

  const threadConversations = useMemo(
    () => visibleConversations.filter((c) => c.kind !== MsgConversationKind.DIRECT),
    [visibleConversations],
  );

  useEffect(() => {
    if (!selectedId || loadingMsgs) return;
    if (!conversations.some((c) => c.id === selectedId)) {
      setSelectedId(null);
      setMessages([]);
    }
  }, [selectedId, conversations, loadingMsgs]);

  const selectedConversation = useMemo(
    () => (selectedId ? conversations.find((c) => c.id === selectedId) ?? null : null),
    [conversations, selectedId],
  );

  const selectConversation = useCallback(async (id: string) => {
    const loadSeq = ++conversationLoadSeqRef.current;
    setSelectedId(id);
    setLoadingMsgs(true);
    try {
      setError("");
      const [detail, msgPage] = await Promise.all([
        fetchConversationDetail(id),
        fetchMessages(id, undefined, { limit: 100 }),
      ]);
      if (loadSeq !== conversationLoadSeqRef.current) return;
      setConversations((prev) => {
        const merged = {
          ...detail.conversation,
          participants: detail.participants,
        };
        const idx = prev.findIndex((c) => c.id === id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...merged };
          return next;
        }
        return [merged, ...prev];
      });
      setMessages(msgPage.items);
    } catch (err) {
      if (loadSeq !== conversationLoadSeqRef.current) return;
      setMessages([]);
      setError(err instanceof MsgVaultApiError ? err.message : "Could not load conversation.");
    } finally {
      if (loadSeq === conversationLoadSeqRef.current) setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "notices") return;
    if (notices.length > 0 && !selectedNoticeId) {
      setSelectedNoticeId(notices[0].id);
    }
  }, [tab, notices, selectedNoticeId]);

  const handleChatStarted = useCallback(
    (conversation: MsgConversationDTO) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conversation.id);
        if (exists) {
          return prev.map((c) => (c.id === conversation.id ? { ...c, ...conversation } : c));
        }
        return [conversation, ...prev];
      });
      const peerId = directPeerUserId(conversation, currentUserId);
      if (peerId) {
        setContacts((prev) =>
          prev.map((c) =>
            c.userId === peerId ? { ...c, existingConversationId: conversation.id } : c,
          ),
        );
      }
      setTab("chats");
      void selectConversation(conversation.id);
    },
    [currentUserId, selectConversation],
  );

  const handleOpenContact = useCallback(
    async (userId: string, existingConversationId: string | null) => {
      if (existingConversationId) {
        void selectConversation(existingConversationId);
        return;
      }
      const match = findDirectConversationByPeer(
        visibleConversations,
        currentUserId,
        userId,
      );
      if (match) {
        void selectConversation(match.id);
        return;
      }
      try {
        const conversation = await startDirectConversation(userId);
        handleChatStarted(conversation);
      } catch (err) {
        setError(
          err instanceof MsgVaultApiError
            ? err.message
            : "Could not open chat for this person.",
        );
      }
    },
    [visibleConversations, currentUserId, selectConversation, handleChatStarted],
  );

  useEffect(() => {
    if (!deepLinkPeerId || deepLinkPeerId === currentUserId) return;
    if (loadingConvs || deepLinkHandledRef.current) return;

    const match = findDirectConversationByPeer(
      visibleConversations,
      currentUserId,
      deepLinkPeerId,
    );
    if (match) {
      deepLinkHandledRef.current = true;
      setTab("chats");
      void selectConversation(match.id);
      return;
    }

    deepLinkHandledRef.current = true;
    setTab("chats");
    void (async () => {
      try {
        const conversation = await startDirectConversation(deepLinkPeerId);
        handleChatStarted(conversation);
      } catch (err) {
        setError(
          err instanceof MsgVaultApiError
            ? err.message
            : "Could not open chat for this person.",
        );
        setStartChatOpen(true);
      }
    })();
  }, [
    visibleConversations,
    currentUserId,
    deepLinkPeerId,
    loadingConvs,
    selectConversation,
    handleChatStarted,
  ]);

  const selectedNotice = useMemo(
    () => notices.find((n) => n.id === selectedNoticeId) ?? null,
    [notices, selectedNoticeId],
  );

  function handleMessageSent(message: MsgMessageDTO) {
    setMessages((prev) => prependVaultMessage(prev, message));
    setConversations((prev) =>
      prev.map((c) =>
        c.id === message.conversationId
          ? { ...c, lastMessageAt: message.createdAt, updatedAt: message.updatedAt }
          : c,
      ),
    );
  }

  function handleConversationUpdated(conversation: MsgConversationDTO) {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversation.id ? { ...c, ...conversation } : c)),
    );
  }

  function handleNoticeRead(n: VaultNoticeItem) {
    setNotices((prev) => prev.map((x) => (x.id === n.id ? n : x)));
    setUnreadNotices((c) => Math.max(0, c - 1));
  }

  const listLoading =
    tab === "requests" ? false : tab === "notices" ? loadingNotices : loadingConvs || (tab === "chats" && loadingContacts);

  return (
    <div className="app-page-shell--msg-vault">
      {error ? (
        <p className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {error}
        </p>
      ) : null}

      <CommunicationShell
        statusBar={
          <CommunicationStatusBar
            active={tab}
            onChange={setTab}
            chatCount={directConversations.length}
            threadCount={threadConversations.length}
            noticeCount={unreadNotices}
            requestDot={requestDot}
          />
        }
        list={
          <ConversationListPanel
            filter={tab}
            currentUserId={currentUserId}
            directConversations={directConversations}
            archivedDirectConversations={archivedDirectConversations}
            threadConversations={threadConversations}
            contacts={contacts}
            notices={notices}
            selectedConversationId={selectedId}
            selectedNoticeId={selectedNoticeId}
            loading={listLoading}
            onlineUserIds={onlineUserIds}
            verifiedUserIds={verifiedUserIds}
            onSelectConversation={(id) => void selectConversation(id)}
            onOpenContact={(userId, existingId) => void handleOpenContact(userId, existingId)}
            onSelectNotice={setSelectedNoticeId}
            onStartChat={() => setStartChatOpen(true)}
            onRequestCount={(count) => setRequestDot(count > 0)}
          />
        }
        main={
          tab === "notices" ? (
            <NoticeDetailPanel
              notice={selectedNotice}
              loading={loadingNotices}
              onRead={handleNoticeRead}
            />
          ) : (
            <ConversationPanel
              conversation={selectedConversation}
              messages={messages}
              currentUserId={currentUserId}
              loading={loadingMsgs}
              onMessageSent={handleMessageSent}
              onConversationUpdated={handleConversationUpdated}
            />
          )
        }
      />

      <StartChatModal
        open={startChatOpen}
        onClose={() => setStartChatOpen(false)}
        onStarted={handleChatStarted}
      />
    </div>
  );
}
