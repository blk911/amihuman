"use client";

import { useEffect, useState } from "react";
import { Ban, Mail, Send, CheckCircle, Trash2, KeyRound } from "lucide-react";
import { formatDisplayInitials, formatDisplayName } from "@/lib/user/display-name";

// ─── Types ────────────────────────────────────────────────────────────────────

type Member = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  status: string;
  relationship: string | null;
  invitedById: string | null;
  createdAt: Date | string;
  selfServiceIdentityChangesRemaining: number;
};

const RELATIONSHIP_META: Record<string, { label: string; bg: string; color: string }> = {
  parent:  { label:"Parent",  bg:"var(--accent-soft)", color:"var(--accent)" },
  child:   { label:"Child",   bg:"var(--accent-soft)", color:"var(--accent)" },
  sibling: { label:"Sibling", bg:"var(--info-bg)", color:"var(--info)" },
  spouse:  { label:"Spouse",  bg:"#F0E3EA", color:"#8B4A6B" },
  so:      { label:"S.O.",    bg:"#F0E3EA", color:"#8B4A6B" },
  frnd:    { label:"Frnd",    bg:"var(--info-bg)", color:"var(--info)" },
  /** Legacy — members invited before BF/GF were retired still show these badges */
  bf:      { label:"BF",      bg:"#F0E3EA", color:"#8B4A6B" },
  gf:      { label:"GF",      bg:"#F0E3EA", color:"#8B4A6B" },
  other:   { label:"Other",   bg:"var(--border-subtle)", color:"var(--muted)" },
};

function RelBadge({ value }: { value: string | null }) {
  if (!value) return null;
  const meta = RELATIONSHIP_META[value];
  if (!meta) return null;
  return (
    <span style={{
      background:meta.bg, color:meta.color,
      fontSize:"10px", fontWeight:700,
      padding:"2px 7px", borderRadius:"999px",
      border:`1px solid ${meta.color}33`,
      whiteSpace:"nowrap" as const,
      letterSpacing:"0.02em",
    }}>
      {meta.label}
    </span>
  );
}

type Invite = {
  id: string;
  recipientEmail: string;
  status: string; // PENDING | ACCEPTED | EXPIRED | CANCELLED
  createdAt: Date | string;
  expiresAt: Date | string;
  acceptedAt: Date | string | null;
  sender: { id: string; firstName: string; lastName: string };
};

type WaitlistPerson = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  createdAt: Date | string;
};

type Props = {
  members: Member[];
  invites: Invite[];
  waitlist: WaitlistPerson[];
};

// ─── Shared styles ────────────────────────────────────────────────────────────

const card = {
  background:"var(--surface-elevated)", borderRadius:"16px",
  border:"1px solid var(--border-subtle)", overflow:"hidden",
  boxShadow:"0 1px 4px rgba(36,26,21,0.06)",
};

const nameStyle = {
  minWidth:"130px", fontWeight:700, color:"var(--ink)",
  fontSize:"14px", whiteSpace:"nowrap" as const,
};

const emailStyle = {
  flex:1, color:"var(--muted-body)", fontSize:"13px",
  overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" as const,
};

const metaStyle = {
  fontSize:"12px", color:"var(--muted)", whiteSpace:"nowrap" as const,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shortDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-US", { month:"short", day:"numeric" });
}

function fullDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" });
}

function initials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
}

// ─── Status badges ────────────────────────────────────────────────────────────

const MEMBER_STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  active:    { bg:"var(--success-bg)", color:"var(--success-ink)" },
  suspended: { bg:"var(--urgent-bg)", color:"var(--urgent-ink)" },
  archived:  { bg:"var(--border-subtle)", color:"var(--muted-body)" },
  blocked:   { bg:"var(--error-bg)", color:"var(--error-ink)" },
};

const INVITE_STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  PENDING:   { bg:"var(--urgent-bg)", color:"var(--urgent-ink)" },
  ACCEPTED:  { bg:"var(--success-bg)", color:"var(--success-ink)" },
  EXPIRED:   { bg:"var(--border-subtle)", color:"var(--muted-body)" },
  CANCELLED: { bg:"var(--error-bg)", color:"var(--error-ink)" },
};

function StatusBadge({ label, colors }: { label: string; colors: { bg: string; color: string } }) {
  return (
    <span style={{
      background:colors.bg, color:colors.color,
      fontSize:"11px", fontWeight:700, padding:"2px 8px",
      borderRadius:"999px", whiteSpace:"nowrap" as const,
      textTransform:"uppercase" as const, letterSpacing:"0.03em",
    }}>
      {label}
    </span>
  );
}

// ─── Admin action buttons ─────────────────────────────────────────────────────

const ACTION_BTN: Record<string, { label: string; bg: string; color: string; title?: string }> = {
  suspend:  { label:"Suspend",  bg:"var(--urgent-bg)", color:"var(--urgent-ink)", title:"Temporary site-wide lockout — blocks sign-in until you Activate or change status. Account row stays in admin lists." },
  archive:  { label:"Archive (legal hold)",  bg:"var(--border-subtle)", color:"var(--muted-body)", title:"Legal / compliance hold — blocks sign-in like suspend, but marks the record for retention and audit review (see internal policy)." },
  block:    { label:"Block",    bg:"var(--error-bg)", color:"var(--error-ink)", title:"Hard site-wide denial — use for abuse or policy violations; restore only via Activate." },
  activate: { label:"Activate", bg:"var(--success-bg)", color:"var(--success-ink)", title:"SITE-WIDE (admin): restore this account to active" },
};

type ActionKey = keyof typeof ACTION_BTN;

/** Row actions — Suspend / Block / Activate only; Archive is in the member detail modal to reduce clutter vs Suspend. */
function inlineMemberActions(current: string): ActionKey[] {
  if (current === "active")    return ["suspend", "block"];
  if (current === "suspended") return ["activate", "block"];
  if (current === "archived")  return ["activate", "block"];
  if (current === "blocked")   return ["activate"];
  return [];
}

/** Detail modal includes Archive (legal hold) alongside other status actions. */
function modalMemberActions(current: string): ActionKey[] {
  if (current === "active")    return ["suspend", "archive", "block"];
  if (current === "suspended") return ["activate", "archive", "block"];
  if (current === "archived")  return ["activate", "block"];
  if (current === "blocked")   return ["activate"];
  return [];
}

function statusForAction(action: ActionKey): string {
  if (action === "suspend")  return "suspended";
  if (action === "archive")  return "archived";
  if (action === "block")    return "blocked";
  return "active";
}

// ─── InfoRow helper for modals ────────────────────────────────────────────────

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"16px",fontSize:"14px"}}>
      <span style={{color:"var(--muted-body)",fontWeight:600}}>{label}</span>
      <span style={{color:"var(--ink)",fontWeight:600,textAlign:"right",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{children}</span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AdminLists({ members: initialMembers, invites: initialInvites, waitlist: initialWaitlist }: Props) {
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [invites, setInvites] = useState<Invite[]>(initialInvites);
  const [waitlist, setWaitlist] = useState<WaitlistPerson[]>(initialWaitlist);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [selectedWaitlist, setSelectedWaitlist] = useState<WaitlistPerson | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // memberId
  const [inviteActioning, setInviteActioning] = useState<string | null>(null); // inviteId
  const [waitlistActioning, setWaitlistActioning] = useState<string | null>(null); // waitlist id
  const [deleteConfirmMember, setDeleteConfirmMember] = useState<Member | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Message compose state
  const [messagingMember, setMessagingMember] = useState<Member | null>(null);
  const [messageBody, setMessageBody] = useState("");
  const [messageSending, setMessageSending] = useState(false);
  const [messageSent, setMessageSent] = useState(false);

  // Link-parent state
  const [linkingMember, setLinkingMember] = useState<Member | null>(null);
  const [linkParentId, setLinkParentId] = useState("");
  const [linkSaving, setLinkSaving] = useState(false);

  const [identityUnlocking, setIdentityUnlocking] = useState<string | null>(null);
  const [passwordResetSending, setPasswordResetSending] = useState<string | null>(null);

  // close modals on Escape
  useEffect(() => {
    if (!selectedMember && !selectedWaitlist && !messagingMember && !deleteConfirmMember) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedMember(null);
        setSelectedWaitlist(null);
        setMessagingMember(null);
        setMessageBody("");
        setMessageSent(false);
        setDeleteConfirmMember(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedMember, selectedWaitlist, messagingMember, deleteConfirmMember]);

  const openMessageModal = (member: Member, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedMember(null);
    setMessageBody("");
    setMessageSent(false);
    setMessagingMember(member);
  };

  const handleSendMessage = async () => {
    if (!messagingMember || !messageBody.trim() || messageSending) return;
    setMessageSending(true);
    try {
      const res = await fetch("/api/admin/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: messagingMember.id, body: messageBody.trim() }),
      });
      if (res.ok) {
        setMessageSent(true);
        setMessageBody("");
        setTimeout(() => {
          setMessagingMember(null);
          setMessageSent(false);
        }, 2200);
      }
    } finally {
      setMessageSending(false);
    }
  };

  // ─── Handle link-parent ──────────────────────────────────────────────────────

  const handleLinkParent = async () => {
    if (!linkingMember || !linkParentId || linkSaving) return;
    setLinkSaving(true);
    try {
      const res = await fetch("/api/admin/link-parent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: linkingMember.id, parentId: linkParentId }),
      });
      if (res.ok) {
        setMembers((prev) =>
          prev.map((m) => m.id === linkingMember.id ? { ...m, invitedById: linkParentId } : m)
        );
        setLinkingMember(null);
        setLinkParentId("");
      }
    } finally {
      setLinkSaving(false);
    }
  };

  // ─── Handle invite cancel (pending) / delete (any status) ──────────────────

  const handleInviteCancel = async (inviteId: string) => {
    setInviteActioning(inviteId);
    try {
      const res = await fetch(`/api/invite/manage/${inviteId}`, { method: "PATCH" });
      if (res.ok) setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    } finally {
      setInviteActioning(null);
    }
  };

  const handleInviteDelete = async (inviteId: string) => {
    setInviteActioning(inviteId);
    try {
      const res = await fetch(`/api/invite/manage/${inviteId}`, { method: "DELETE" });
      if (res.ok) setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    } finally {
      setInviteActioning(null);
    }
  };

  const handleWaitlistDelete = async (person: WaitlistPerson) => {
    if (
      !window.confirm(
        `Remove ${person.firstName} ${person.lastName} (${person.email}) from the waitlist?`,
      )
    ) {
      return;
    }
    setWaitlistActioning(person.id);
    try {
      const res = await fetch(`/api/admin/waitlist/${person.id}`, { method: "DELETE" });
      if (res.ok) {
        setWaitlist((prev) => prev.filter((p) => p.id !== person.id));
        if (selectedWaitlist?.id === person.id) setSelectedWaitlist(null);
      }
    } finally {
      setWaitlistActioning(null);
    }
  };

  // ─── Handle member status action ────────────────────────────────────────────

  const handleUnlockIdentity = async (member: Member) => {
    if (member.role === "founder") return;
    if (
      !window.confirm(
        `Grant ${member.firstName} ${member.lastName} another self-service identity change? Use for legitimate cases (legal name, divorce, recovery, etc.).`,
      )
    ) {
      return;
    }
    setIdentityUnlocking(member.id);
    try {
      const res = await fetch("/api/admin/identity-change/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.id }),
      });
      if (res.ok) {
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id ? { ...m, selfServiceIdentityChangesRemaining: 1 } : m,
          ),
        );
        setSelectedMember((prev) =>
          prev?.id === member.id ? { ...prev, selfServiceIdentityChangesRemaining: 1 } : prev,
        );
      }
    } finally {
      setIdentityUnlocking(null);
    }
  };

  const handleAdminPasswordReset = async (member: Member) => {
    if (
      !window.confirm(
        `Send a password reset email to ${member.email}? The link expires in 1 hour.`,
      )
    ) {
      return;
    }
    setPasswordResetSending(member.id);
    try {
      const res = await fetch("/api/admin/members/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof data?.error === "string" ? data.error : "Could not send reset email");
        return;
      }
      window.alert(`Reset link sent to ${member.email}`);
    } finally {
      setPasswordResetSending(null);
    }
  };

  const handleAction = async (member: Member, action: ActionKey, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStatus = statusForAction(action);
    setActionLoading(member.id);
    try {
      const res = await fetch("/api/admin/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.id, status: newStatus }),
      });
      if (res.ok) {
        setMembers((prev) =>
          prev.map((m) => m.id === member.id ? { ...m, status: newStatus } : m)
        );
        if (selectedMember?.id === member.id) {
          setSelectedMember((prev) => prev ? { ...prev, status: newStatus } : null);
        }
      }
    } finally {
      setActionLoading(null);
    }
  };

  const openMemberDeleteConfirm = (member: Member, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDeleteError(null);
    setDeleteConfirmMember(member);
  };

  const handleConfirmMemberDelete = async () => {
    if (!deleteConfirmMember || deleteSubmitting) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/admin/members", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: deleteConfirmMember.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        const removedId = deleteConfirmMember.id;
        setMembers((prev) => prev.filter((m) => m.id !== removedId));
        setSelectedMember((prev) => (prev?.id === removedId ? null : prev));
        setMessagingMember((prev) => (prev?.id === removedId ? null : prev));
        setDeleteConfirmMember(null);
        setDeleteError(null);
      } else {
        setDeleteError(data.error ?? `Delete failed (${res.status})`);
      }
    } catch {
      setDeleteError("Network error — could not delete member.");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // ─── Invite status counts ────────────────────────────────────────────────────

  const pendingCount = invites.filter((i) => i.status === "PENDING").length;

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        .al-row:hover { background:var(--surface); }
        .al-action-btn:hover { filter: brightness(0.93); }
      `}</style>

      <div style={{display:"flex",flexDirection:"column",gap:"18px",width:"100%"}}>

        {/* ── MEMBERS ─────────────────────────────────────────────────────────── */}
        <section style={card}>
          <div style={{padding:"12px 20px",borderBottom:"1px solid var(--border-subtle)",display:"flex",alignItems:"center",gap:"10px"}}>
            <h2 style={{fontSize:"15px",fontWeight:800,color:"var(--ink)",flex:1}}>Members</h2>
            <span style={{fontSize:"12px",color:"var(--muted)"}}>{members.length} shown</span>
          </div>

          {members.length === 0 ? (
            <div style={{padding:"24px",fontSize:"14px",color:"var(--muted)",textAlign:"center"}}>No members yet.</div>
          ) : members.map((member, index) => {
            const statusColors = MEMBER_STATUS_COLORS[member.status] ?? MEMBER_STATUS_COLORS.active;
            const actions = inlineMemberActions(member.status);
            const isLast = index === members.length - 1;
            const loading = actionLoading === member.id;

            return (
              <div
                key={member.id}
                className="al-row"
                onClick={() => setSelectedMember(member)}
                style={{
                  display:"flex", alignItems:"center", gap:"12px",
                  padding:"10px 20px",
                  borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                  cursor:"pointer", transition:"background 0.1s",
                  opacity: loading ? 0.6 : 1,
                }}
              >
                {/* Avatar */}
                <div style={{
                  width:"32px",height:"32px",borderRadius:"50%",flexShrink:0,
                  background:"var(--ink)",display:"flex",alignItems:"center",justifyContent:"center",
                  color:"white",fontSize:"11px",fontWeight:700,
                }}>
                  {formatDisplayInitials(member)}
                </div>

                {/* Name + relationship */}
                <div style={{ display:"flex", alignItems:"center", gap:"6px", minWidth:"130px" }}>
                  <span style={nameStyle}>{formatDisplayName(member)}</span>
                  <RelBadge value={member.relationship} />
                </div>

                {/* Email — hidden on mobile */}
                <div className="al-col-secondary" style={emailStyle}>{member.email}</div>

                {/* Role · Date — hidden on mobile */}
                <div className="al-col-secondary" style={metaStyle}>{member.role} · {shortDate(member.createdAt)}</div>

                {/* Status badge */}
                <StatusBadge label={member.status} colors={statusColors} />

                {/* Action buttons */}
                <div style={{display:"flex",gap:"4px",flexShrink:0}} onClick={(e) => e.stopPropagation()}>
                  {/* Mail icon */}
                  <button
                    title={`Message ${member.firstName}`}
                    onClick={(e) => openMessageModal(member, e)}
                    style={{
                      display:"flex", alignItems:"center", justifyContent:"center",
                      width:"26px", height:"26px", borderRadius:"6px",
                      background:"var(--info-bg)", color:"var(--info)",
                      border:"none", cursor:"pointer", flexShrink:0,
                      transition:"filter 0.1s",
                    }}
                  >
                    <Mail style={{width:"12px",height:"12px"}} />
                  </button>
                  {/* Link-parent icon — repair orphan tree placement */}
                  <button
                    title={member.invitedById ? "Re-link tree parent" : "Link to tree parent"}
                    onClick={(e) => { e.stopPropagation(); setLinkingMember(member); setLinkParentId(member.invitedById ?? ""); }}
                    style={{
                      display:"flex", alignItems:"center", justifyContent:"center",
                      width:"26px", height:"26px", borderRadius:"6px",
                      background: member.invitedById ? "var(--success-bg)" : "var(--urgent-bg)",
                      color: member.invitedById ? "var(--success)" : "var(--urgent-ink)",
                      border:"none", cursor:"pointer", flexShrink:0,
                      transition:"filter 0.1s",
                    }}
                  >
                    <Send style={{width:"11px",height:"11px"}} />
                  </button>
                  {actions.map((action) => {
                    const btn = ACTION_BTN[action];
                    if (!btn) return null;
                    return (
                      <button
                        key={action}
                        className="al-action-btn"
                        disabled={loading}
                        title={btn.title}
                        onClick={(e) => handleAction(member, action, e)}
                        style={{
                          background:btn.bg, color:btn.color,
                          border:"none", borderRadius:"6px",
                          fontSize:"11px", fontWeight:700,
                          padding:"3px 8px", cursor:"pointer",
                          transition:"filter 0.1s",
                        }}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                  {member.role !== "founder" && (
                    <button
                      type="button"
                      disabled={loading}
                      title="Permanently delete this member account and cascaded data (studios they own, profile, sessions)"
                      onClick={(e) => openMemberDeleteConfirm(member, e)}
                      style={{
                        display:"flex", alignItems:"center", gap:"4px",
                        background:"var(--border-subtle)", color:"var(--muted-body)",
                        border:"1px solid var(--border-subtle)", borderRadius:"6px",
                        fontSize:"11px", fontWeight:700,
                        padding:"3px 8px", cursor: loading ? "wait" : "pointer",
                        flexShrink:0,
                      }}
                    >
                      <Trash2 style={{width:"11px",height:"11px"}} />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* ── INVITES ─────────────────────────────────────────────────────────── */}
        <section style={card}>
          <div style={{padding:"12px 20px",borderBottom:"1px solid var(--border-subtle)",display:"flex",alignItems:"center",gap:"10px"}}>
            <h2 style={{fontSize:"15px",fontWeight:800,color:"var(--ink)",flex:1}}>Invites</h2>
            {pendingCount > 0 && (
              <span style={{
                background:"var(--urgent-bg)",color:"var(--urgent-ink)",
                fontSize:"11px",fontWeight:700,
                padding:"2px 9px",borderRadius:"999px",
              }}>
                {pendingCount} pending
              </span>
            )}
            <span style={{fontSize:"12px",color:"var(--muted)"}}>{invites.length} shown</span>
          </div>

          {invites.length === 0 ? (
            <div style={{padding:"24px",fontSize:"14px",color:"var(--muted)",textAlign:"center"}}>No invites sent yet.</div>
          ) : invites.map((invite, index) => {
            const statusColors = INVITE_STATUS_COLORS[invite.status] ?? INVITE_STATUS_COLORS.PENDING;
            const isLast = index === invites.length - 1;
            const isPending = invite.status === "PENDING";
            const loading = inviteActioning === invite.id;
            return (
              <div
                key={invite.id}
                style={{
                  display:"flex", alignItems:"center", gap:"12px",
                  padding:"10px 20px",
                  borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                  opacity: loading ? 0.6 : 1,
                  transition:"opacity 0.15s",
                }}
              >
                {/* Recipient email */}
                <div style={{...emailStyle, minWidth:"170px", flex:"none", fontWeight:600, color:"var(--ink)"}}>
                  {invite.recipientEmail}
                </div>

                {/* Sent by — hidden on mobile */}
                <div className="al-col-secondary" style={{...emailStyle, fontSize:"12px"}}>
                  sent by {invite.sender.firstName} {invite.sender.lastName}
                </div>

                {/* Date — hidden on mobile */}
                <div className="al-col-secondary" style={metaStyle}>{shortDate(invite.createdAt)}</div>

                {/* Status badge */}
                <StatusBadge label={invite.status} colors={statusColors} />

                {/* Cancel (pending) or Delete (accepted/expired) */}
                {isPending ? (
                  <button
                    disabled={loading}
                    onClick={() => handleInviteCancel(invite.id)}
                    style={{
                      display:"flex", alignItems:"center", gap:"4px",
                      background:"var(--error-bg)", color:"var(--error)",
                      border:"1px solid var(--error)", borderRadius:"6px",
                      fontSize:"11px", fontWeight:700,
                      padding:"3px 8px", cursor:"pointer", flexShrink:0,
                    }}
                  >
                    <Ban style={{width:"11px",height:"11px"}} />
                    {loading ? "…" : "Cancel"}
                  </button>
                ) : (
                  <button
                    disabled={loading}
                    onClick={() => handleInviteDelete(invite.id)}
                    style={{
                      display:"flex", alignItems:"center", gap:"4px",
                      background:"var(--border-subtle)", color:"var(--muted-body)",
                      border:"1px solid var(--border-subtle)", borderRadius:"6px",
                      fontSize:"11px", fontWeight:700,
                      padding:"3px 8px", cursor:"pointer", flexShrink:0,
                    }}
                  >
                    <Trash2 style={{width:"11px",height:"11px"}} />
                    {loading ? "…" : "Delete"}
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* ── WAITLIST ─────────────────────────────────────────────────────────── */}
        <section style={card}>
          <div style={{padding:"12px 20px",borderBottom:"1px solid var(--border-subtle)"}}>
            <h2 style={{fontSize:"15px",fontWeight:800,color:"var(--ink)"}}>Waitlist</h2>
          </div>
          {waitlist.length === 0 ? (
            <div style={{padding:"24px",fontSize:"14px",color:"var(--muted)",textAlign:"center"}}>
              No waitlist requests yet.
            </div>
          ) : waitlist.map((person, index) => (
            <div
              key={person.id}
              className="al-row"
              onClick={() => setSelectedWaitlist(person)}
              style={{
                display:"flex", alignItems:"center", gap:"12px",
                padding:"10px 20px",
                borderBottom: index === waitlist.length - 1 ? "none" : "1px solid var(--border-subtle)",
                cursor:"pointer", transition:"background 0.1s",
              }}
            >
              <div style={nameStyle}>{person.firstName} {person.lastName}</div>
              <div className="al-col-secondary" style={emailStyle}>{person.email}</div>
              <div className="al-col-secondary" style={metaStyle}>{person.phone ?? "—"} · {shortDate(person.createdAt)}</div>
              <div style={{display:"flex", alignItems:"center", gap:"6px", marginLeft:"auto", flexShrink:0}} onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    window.location.href = `/invite?prefill=${encodeURIComponent(person.email)}`;
                  }}
                  style={{
                    background:"var(--accent)", color:"white", border:"none",
                    borderRadius:"7px", fontSize:"11px", fontWeight:700,
                    padding:"4px 10px", cursor:"pointer",
                  }}
                >
                  Invite →
                </button>
                <button
                  disabled={waitlistActioning === person.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWaitlistDelete(person);
                  }}
                  style={{
                    display:"flex", alignItems:"center", gap:"4px",
                    background:"var(--border-subtle)", color:"var(--muted-body)",
                    border:"1px solid var(--border-subtle)", borderRadius:"6px",
                    fontSize:"11px", fontWeight:700,
                    padding:"3px 8px", cursor:"pointer",
                  }}
                >
                  <Trash2 style={{width:"11px",height:"11px"}} />
                  {waitlistActioning === person.id ? "…" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </section>

      </div>

      {/* ── Modal — member detail ──────────────────────────────────────────────── */}
      {selectedMember && (
        <div
          onClick={(e) => e.target === e.currentTarget && setSelectedMember(null)}
          style={{position:"fixed",inset:0,background:"rgba(36,26,21,0.4)",zIndex:50,display:"flex",alignItems:"center",justifyContent:"center"}}
        >
          <div style={{position:"relative",background:"white",maxWidth:"420px",width:"90vw",borderRadius:"18px",padding:"32px",boxShadow:"0 24px 64px rgba(0,0,0,0.18)"}}>
            <button
              onClick={() => setSelectedMember(null)}
              style={{position:"absolute",top:"16px",right:"20px",border:"none",background:"transparent",fontSize:"20px",color:"var(--muted)",cursor:"pointer"}}
            >×</button>

            <div style={{width:"48px",height:"48px",borderRadius:"50%",background:"var(--ink)",display:"flex",alignItems:"center",justifyContent:"center",color:"white",fontWeight:700}}>
              {formatDisplayInitials(selectedMember)}
            </div>
            <h2 style={{fontSize:"22px",fontWeight:800,color:"var(--ink)",marginTop:"12px"}}>
              {formatDisplayName(selectedMember)}
            </h2>
            <p style={{fontSize:"14px",color:"var(--muted-body)",marginTop:"4px"}}>{selectedMember.email}</p>

            <div style={{height:"1px",background:"var(--border-subtle)",margin:"20px 0"}} />

            <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
              <InfoRow label="Role">
                <span style={{background:"var(--urgent-bg)",color:"var(--urgent-ink)",padding:"2px 10px",borderRadius:"999px",fontSize:"12px",fontWeight:700}}>
                  {selectedMember.role}
                </span>
              </InfoRow>
              <InfoRow label="Status">
                <StatusBadge
                  label={selectedMember.status}
                  colors={MEMBER_STATUS_COLORS[selectedMember.status] ?? MEMBER_STATUS_COLORS.active}
                />
              </InfoRow>
              {selectedMember.relationship && (
                <InfoRow label="Relationship">
                  <RelBadge value={selectedMember.relationship} />
                </InfoRow>
              )}
              <InfoRow label="Member since">{fullDate(selectedMember.createdAt)}</InfoRow>
              <InfoRow label="Email">{selectedMember.email}</InfoRow>
              <InfoRow label="Identity self-service">
                <span style={{ fontWeight: 700 }}>
                  {selectedMember.selfServiceIdentityChangesRemaining ?? 1} left
                </span>
              </InfoRow>
              <p style={{ fontSize: "11px", color: "var(--muted)", margin: "-8px 0 0", lineHeight: 1.45 }}>
                Remaining self-requested identity updates (name / email / mobile in Settings). Each approved change uses one slot; admins can unlock another.
              </p>
            </div>

            {selectedMember.role !== "founder" &&
              (selectedMember.selfServiceIdentityChangesRemaining ?? 0) <= 0 && (
                <>
                  <div style={{ height: "1px", background: "var(--border-subtle)", margin: "16px 0" }} />
                  <button
                    type="button"
                    disabled={identityUnlocking === selectedMember.id}
                    onClick={() => handleUnlockIdentity(selectedMember)}
                    style={{
                      width: "100%",
                      height: "40px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      background: "var(--accent-soft)",
                      color: "var(--accent-strong)",
                      border: "1px solid #E8B8CC",
                      borderRadius: "10px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: identityUnlocking === selectedMember.id ? "wait" : "pointer",
                      opacity: identityUnlocking === selectedMember.id ? 0.75 : 1,
                    }}
                  >
                    {identityUnlocking === selectedMember.id ? "Unlocking…" : "Unlock identity self-service"}
                  </button>
                  <p style={{ fontSize: "11px", color: "var(--muted-body)", margin: "8px 0 0", textAlign: "center" }}>
                    Restores one governed name / email / mobile update for this member.
                  </p>
                </>
              )}

            {/* Message button */}
            <div style={{height:"1px",background:"var(--border-subtle)",margin:"20px 0"}} />
            <button
              onClick={(e) => openMessageModal(selectedMember, e)}
              style={{
                width:"100%", height:"40px",
                display:"flex", alignItems:"center", justifyContent:"center", gap:"8px",
                background:"var(--info-bg)", color:"var(--info)",
                border:"1px solid #B9D3DF", borderRadius:"10px",
                fontSize:"13px", fontWeight:700, cursor:"pointer",
              }}
            >
              <Mail style={{width:"14px",height:"14px"}} />
              Send private message
            </button>

            <button
              type="button"
              disabled={
                passwordResetSending === selectedMember.id || selectedMember.status !== "active"
              }
              onClick={(e) => {
                e.stopPropagation();
                void handleAdminPasswordReset(selectedMember);
              }}
              style={{
                width: "100%",
                height: "40px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                background: "var(--urgent-bg)",
                color: "var(--urgent)",
                border: "1px solid #E0B978",
                borderRadius: "10px",
                fontSize: "13px",
                fontWeight: 700,
                cursor:
                  passwordResetSending === selectedMember.id || selectedMember.status !== "active"
                    ? "wait"
                    : "pointer",
                opacity:
                  passwordResetSending === selectedMember.id || selectedMember.status !== "active"
                    ? 0.65
                    : 1,
              }}
            >
              <KeyRound style={{ width: "14px", height: "14px" }} />
              {passwordResetSending === selectedMember.id ? "Sending…" : "Email password reset link"}
            </button>

            {/* Status action buttons in modal */}
            {modalMemberActions(selectedMember.status).length > 0 && (
              <>
                <div style={{height:"1px",background:"var(--border-subtle)",margin:"16px 0"}} />
                <div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}>
                  {modalMemberActions(selectedMember.status).map((action) => {
                    const btn = ACTION_BTN[action];
                    if (!btn) return null;
                    const loading = actionLoading === selectedMember.id;
                    return (
                      <button
                        key={action}
                        className="al-action-btn"
                        disabled={loading}
                        title={btn.title}
                        onClick={(e) => handleAction(selectedMember, action, e)}
                        style={{
                          flex:1, height:"38px",
                          background:btn.bg, color:btn.color,
                          border:`1px solid ${btn.color}22`,
                          borderRadius:"9px", fontSize:"13px", fontWeight:700,
                          cursor:"pointer", transition:"filter 0.1s",
                        }}
                      >
                        {loading ? "..." : btn.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {selectedMember.role !== "founder" && (
              <>
                <div style={{height:"1px",background:"var(--border-subtle)",margin:"16px 0"}} />
                <button
                  type="button"
                  disabled={actionLoading === selectedMember.id}
                  onClick={(e) => openMemberDeleteConfirm(selectedMember, e)}
                  style={{
                    width:"100%",
                    display:"flex", alignItems:"center", justifyContent:"center", gap:"6px",
                    background:"var(--border-subtle)", color:"var(--muted-body)",
                    border:"1px solid var(--border-subtle)", borderRadius:"10px",
                    fontSize:"13px", fontWeight:700,
                    height:"40px", cursor:"pointer",
                  }}
                >
                  <Trash2 style={{width:"14px",height:"14px"}} />
                  Delete member…
                </button>
                <p style={{fontSize:"11px",color:"var(--muted-body)",margin:"8px 0 0",textAlign:"center"}}>
                  Removes the account permanently after confirmation (cannot delete founder).
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Modal — confirm delete member ─────────────────────────────────────── */}
      {deleteConfirmMember && (
        <div
          onClick={(e) => e.target === e.currentTarget && !deleteSubmitting && setDeleteConfirmMember(null)}
          style={{position:"fixed",inset:0,background:"rgba(36,26,21,0.4)",zIndex:60,display:"flex",alignItems:"center",justifyContent:"center",padding:"16px"}}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-delete-title"
            style={{background:"white",borderRadius:"16px",padding:"24px",width:"100%",maxWidth:"420px",display:"flex",flexDirection:"column",gap:"16px",boxShadow:"0 24px 64px rgba(0,0,0,0.18)"}}
          >
            <h3 id="member-delete-title" style={{fontSize:"17px",fontWeight:800,color:"var(--ink)",margin:0}}>
              Delete member?
            </h3>
            <p style={{fontSize:"14px",color:"var(--muted-body)",margin:0,lineHeight:1.55}}>
              This permanently deletes{" "}
              <strong>{formatDisplayName(deleteConfirmMember)}</strong>
              {" "}({deleteConfirmMember.email}) — profile, sessions, Msg Vault participation, trust units, and related data. This cannot be undone.
            </p>
            {deleteError ? (
              <p role="alert" style={{ fontSize: 13, color: "var(--error-ink)", margin: 0, lineHeight: 1.45 }}>
                {deleteError}
              </p>
            ) : null}
            <div style={{display:"flex",gap:"10px",justifyContent:"flex-end",flexWrap:"wrap"}}>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => setDeleteConfirmMember(null)}
                style={{
                  padding:"10px 18px",borderRadius:"10px",
                  border:"1px solid var(--border-subtle)",background:"white",
                  fontSize:"13px",fontWeight:700,cursor:"pointer",color:"var(--muted-body)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleConfirmMemberDelete}
                style={{
                  padding:"10px 18px",borderRadius:"10px",
                  border:"1px solid var(--error)",background:"var(--error-bg)",
                  fontSize:"13px",fontWeight:700,cursor:"pointer",color:"var(--error-ink)",
                  display:"flex",alignItems:"center",gap:"6px",
                  opacity: deleteSubmitting ? 0.7 : 1,
                }}
              >
                <Trash2 style={{width:"14px",height:"14px"}} />
                {deleteSubmitting ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal — link tree parent ─────────────────────────────────────────── */}
      {linkingMember && (
        <div
          onClick={(e) => e.target === e.currentTarget && (setLinkingMember(null), setLinkParentId(""))}
          style={{position:"fixed",inset:0,background:"rgba(36,26,21,0.4)",zIndex:50,display:"flex",alignItems:"center",justifyContent:"center",padding:"16px"}}
        >
          <div style={{background:"white",borderRadius:"16px",padding:"24px",width:"100%",maxWidth:"400px",display:"flex",flexDirection:"column",gap:"16px"}}>
            <div>
              <h3 style={{fontSize:"15px",fontWeight:800,color:"var(--ink)",margin:0}}>Link tree parent</h3>
              <p style={{fontSize:"13px",color:"var(--muted-body)",margin:"4px 0 0"}}>
                Set who invited <strong>{linkingMember.firstName} {linkingMember.lastName}</strong> into the tree.
              </p>
            </div>
            <div>
              <label style={{fontSize:"12px",fontWeight:700,color:"var(--muted-body)",display:"block",marginBottom:"6px"}}>INVITED BY</label>
              <select
                value={linkParentId}
                onChange={(e) => setLinkParentId(e.target.value)}
                style={{width:"100%",padding:"9px 12px",borderRadius:"8px",border:"1px solid var(--border-subtle)",fontSize:"14px",background:"white",color:"var(--ink)"}}
              >
                <option value="">— select a member —</option>
                {members
                  .filter((m) => m.id !== linkingMember.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.firstName} {m.lastName} ({m.email})
                    </option>
                  ))}
              </select>
            </div>
            <div style={{display:"flex",gap:"8px",justifyContent:"flex-end"}}>
              <button
                onClick={() => { setLinkingMember(null); setLinkParentId(""); }}
                style={{padding:"8px 16px",borderRadius:"8px",border:"1px solid var(--border-subtle)",background:"white",fontSize:"13px",fontWeight:700,cursor:"pointer",color:"var(--muted-body)"}}
              >
                Cancel
              </button>
              <button
                disabled={!linkParentId || linkSaving}
                onClick={handleLinkParent}
                style={{padding:"8px 16px",borderRadius:"8px",border:"none",background:"var(--accent)",color:"white",fontSize:"13px",fontWeight:700,cursor:linkParentId ? "pointer" : "not-allowed",opacity:linkParentId ? 1 : 0.5}}
              >
                {linkSaving ? "Saving…" : "Save link"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal — admin compose message ─────────────────────────────────────── */}
      {messagingMember && (
        <div
          onClick={(e) => e.target === e.currentTarget && (setMessagingMember(null), setMessageBody(""), setMessageSent(false))}
          style={{position:"fixed",inset:0,background:"rgba(36,26,21,0.4)",zIndex:50,display:"flex",alignItems:"center",justifyContent:"center"}}
        >
          <div style={{position:"relative",background:"white",maxWidth:"440px",width:"90vw",borderRadius:"18px",overflow:"hidden",boxShadow:"0 24px 64px rgba(0,0,0,0.18)"}}>
            {/* Header */}
            <div style={{background:"var(--ink)",padding:"18px 24px",display:"flex",alignItems:"center",gap:"10px"}}>
              <Mail style={{width:15,height:15,color:"var(--gold)"}} />
              <span style={{fontSize:"13px",fontWeight:700,color:"white"}}>
                Private message to {messagingMember.firstName} {messagingMember.lastName}
              </span>
              <button
                onClick={() => { setMessagingMember(null); setMessageBody(""); setMessageSent(false); }}
                style={{marginLeft:"auto",background:"rgba(255,255,255,0.12)",border:"none",borderRadius:"6px",padding:"4px 6px",cursor:"pointer",color:"white",fontSize:"16px",lineHeight:1}}
              >×</button>
            </div>

            <div style={{padding:"24px"}}>
              {messageSent ? (
                <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"10px",padding:"12px 0"}}>
                  <CheckCircle style={{width:36,height:36,color:"var(--success)"}} />
                  <p style={{fontWeight:700,color:"var(--ink)",fontSize:"15px",margin:0}}>Message sent!</p>
                  <p style={{fontSize:"13px",color:"var(--muted-body)",margin:0,textAlign:"center"}}>
                    Delivered to {messagingMember.firstName}&apos;s Private Feed and inbox.
                  </p>
                </div>
              ) : (
                <>
                  <p style={{fontSize:"13px",color:"var(--muted-body)",margin:"0 0 14px"}}>
                    This will appear in their <strong>Private Feed</strong> as a DM and trigger an <strong>email notification</strong>.
                  </p>
                  <textarea
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    placeholder={`Write your message to ${messagingMember.firstName}…`}
                    rows={5}
                    maxLength={1000}
                    autoFocus
                    style={{
                      width:"100%", padding:"10px 12px", borderRadius:"10px",
                      border:"1px solid var(--border-subtle)", fontSize:"14px",
                      resize:"vertical", outline:"none", boxSizing:"border-box",
                      lineHeight:1.6,
                    }}
                  />
                  <div style={{marginTop:"14px",display:"flex",justifyContent:"flex-end",gap:"10px"}}>
                    <button
                      onClick={() => { setMessagingMember(null); setMessageBody(""); }}
                      style={{padding:"9px 18px",borderRadius:"10px",background:"var(--border-subtle)",color:"var(--muted-body)",border:"none",fontSize:"13px",fontWeight:600,cursor:"pointer"}}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSendMessage}
                      disabled={messageSending || !messageBody.trim()}
                      style={{
                        padding:"9px 20px",borderRadius:"10px",background:"var(--ink)",color:"white",
                        border:"none",fontSize:"13px",fontWeight:700,cursor:"pointer",
                        display:"flex",alignItems:"center",gap:"7px",
                        opacity: messageSending || !messageBody.trim() ? 0.5 : 1,
                      }}
                    >
                      <Send style={{width:13,height:13}} />
                      {messageSending ? "Sending…" : "Send message"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal — waitlist detail ────────────────────────────────────────────── */}
      {selectedWaitlist && (
        <div
          onClick={(e) => e.target === e.currentTarget && setSelectedWaitlist(null)}
          style={{position:"fixed",inset:0,background:"rgba(36,26,21,0.4)",zIndex:50,display:"flex",alignItems:"center",justifyContent:"center"}}
        >
          <div style={{position:"relative",background:"white",maxWidth:"420px",width:"90vw",borderRadius:"18px",padding:"32px",boxShadow:"0 24px 64px rgba(0,0,0,0.18)"}}>
            <button
              onClick={() => setSelectedWaitlist(null)}
              style={{position:"absolute",top:"16px",right:"20px",border:"none",background:"transparent",fontSize:"20px",color:"var(--muted)",cursor:"pointer"}}
            >×</button>

            <div style={{width:"48px",height:"48px",borderRadius:"50%",background:"linear-gradient(135deg,var(--urgent),var(--accent))",display:"flex",alignItems:"center",justifyContent:"center",color:"white",fontWeight:700}}>
              {initials(selectedWaitlist.firstName, selectedWaitlist.lastName)}
            </div>
            <h2 style={{fontSize:"22px",fontWeight:800,color:"var(--ink)",marginTop:"12px"}}>
              {selectedWaitlist.firstName} {selectedWaitlist.lastName}
            </h2>
            <p style={{fontSize:"14px",color:"var(--muted-body)",marginTop:"4px"}}>{selectedWaitlist.email}</p>

            <div style={{height:"1px",background:"var(--border-subtle)",margin:"20px 0"}} />

            <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
              <InfoRow label="Phone">{selectedWaitlist.phone ?? "Not provided"}</InfoRow>
              <InfoRow label="Requested">{fullDate(selectedWaitlist.createdAt)}</InfoRow>
              <InfoRow label="Email">{selectedWaitlist.email}</InfoRow>
            </div>

            <div style={{display:"flex", gap:"10px", marginTop:"24px"}}>
              <button
                onClick={() => { window.location.href = `/invite?prefill=${encodeURIComponent(selectedWaitlist.email)}`; }}
                style={{flex:1,height:"44px",background:"var(--accent)",color:"white",fontWeight:700,borderRadius:"10px",fontSize:"14px",border:"none",cursor:"pointer"}}
              >
                Send Invite →
              </button>
              <button
                disabled={waitlistActioning === selectedWaitlist.id}
                onClick={() => handleWaitlistDelete(selectedWaitlist)}
                style={{
                  display:"flex", alignItems:"center", justifyContent:"center", gap:"6px",
                  height:"44px", padding:"0 16px",
                  background:"var(--border-subtle)", color:"var(--muted-body)",
                  border:"1px solid var(--border-subtle)", borderRadius:"10px",
                  fontSize:"14px", fontWeight:700, cursor:"pointer",
                }}
              >
                <Trash2 style={{width:"14px",height:"14px"}} />
                {waitlistActioning === selectedWaitlist.id ? "…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
