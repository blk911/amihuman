"use client";

import type { MsgVaultTabId } from "@/components/msg-vault/MsgVaultTabs";
import { CommunicationStatusPill } from "@/components/ui/msg-vault";

export function CommunicationStatusBar({
  active,
  onChange,
  chatCount,
  threadCount,
  noticeCount,
  requestDot = false,
}: {
  active: MsgVaultTabId;
  onChange: (tab: MsgVaultTabId) => void;
  chatCount: number;
  threadCount: number;
  noticeCount: number;
  requestDot?: boolean;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="tablist"
      aria-label="Msg Vault filters"
    >
      <CommunicationStatusPill
        active={active === "chats"}
        onClick={() => onChange("chats")}
      >
        Chats {chatCount}
      </CommunicationStatusPill>
      <CommunicationStatusPill
        active={active === "threads"}
        onClick={() => onChange("threads")}
      >
        Threads {threadCount}
      </CommunicationStatusPill>
      <CommunicationStatusPill
        active={active === "notices"}
        onClick={() => onChange("notices")}
      >
        Notices {noticeCount}
      </CommunicationStatusPill>
      <CommunicationStatusPill
        active={active === "requests"}
        onClick={() => onChange("requests")}
        aria-label={requestDot ? "Requests, new" : "Requests"}
      >
        Requests
        {requestDot ? <span aria-hidden className="ml-1 inline-block h-2 w-2 rounded-full bg-emerald-500" /> : null}
      </CommunicationStatusPill>
    </div>
  );
}
