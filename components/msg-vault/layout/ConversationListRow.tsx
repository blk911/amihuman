"use client";

import { MemberAvatar } from "@/components/vault/MemberAvatar";
import { VerifiedHumanBadge } from "@/components/universe/VerifiedHumanBadge";
import { ThreadStatusDot } from "@/components/vault/ThreadStatusDot";
import { CommunicationListRow } from "@/components/ui/msg-vault";

export function ConversationListRow({
  title,
  preview,
  firstName,
  lastName,
  photoUrl,
  online = false,
  verified = false,
  active,
  unread = 0,
  onClick,
}: {
  title: string;
  preview: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  online?: boolean;
  verified?: boolean;
  active?: boolean;
  unread?: number;
  onClick: () => void;
}) {
  return (
    <CommunicationListRow type="button" active={active} onClick={onClick} title={title}>
      <span className="relative inline-flex shrink-0">
        <MemberAvatar firstName={firstName} lastName={lastName} photoUrl={photoUrl} size={36} />
        {verified ? (
          <span className="absolute -right-1 -top-1">
            <VerifiedHumanBadge />
          </span>
        ) : null}
        {online ? (
          <span
            aria-hidden
            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
          />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] font-semibold text-stone-900">{title}</span>
          {preview ? (
            <span className="shrink-0 text-[10px] text-stone-400">{preview}</span>
          ) : null}
        </span>
      </span>
      <ThreadStatusDot unread={unread} />
    </CommunicationListRow>
  );
}
