"use client";
// app/(app)/invite/InviteClient.tsx

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Mail, Send, Clock, CheckCircle, XCircle, AlertCircle, RefreshCw, X, Ban, Trash2, ChevronRight } from "lucide-react";
import TrustUnitModal from "@/components/invite/TrustUnitModal";
import type { InviteEmailPreview } from "@/lib/email/invite-message";
import { dedupeSentInvites } from "@/lib/invite/dedupe-sent";
import { inviteResendWaitMinutes, inviteResendWaitMs } from "@/lib/invite/resend-cooldown";
import {
  type InviteKind,
  type FamilyYouthAgeGroup,
  INVITE_KINDS,
  WHO_ARE_YOU_INVITING_HEADING,
  STEWARD_DECLARATION_LABEL,
  MINOR_BOUNDARIES_NOTE,
  ADULT_CHILD_NOTE,
  BUSINESS_WORKSPACE_NOTE,
  FAMILY_YOUTH_AGE_GROUPS,
  inviteKindLabel,
  confirmChecklist,
  inviteFormFromStored,
  inviteIntentForKind,
  inviteeAgeBracketForYouth,
  defaultRelationshipForKind,
} from "@/components/invite/inviteUxCopy";

interface Invite {
  id: string;
  token: string;
  recipientEmail: string;
  relationship: string | null;
  inviteIntent?: string | null;
  inviteeAgeBracket?: string | null;
  stewardDeclaration?: boolean;
  status: "PENDING" | "ACCEPTED" | "REGISTERED" | "EXPIRED" | "CANCELLED";
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  sendCount?: number;
  lastSentAt?: string | null;
  recipientAccount?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    status: string;
  } | null;
  resetRequests?: Array<{ id: string; status: string; createdAt: string }>;
  /** For ACCEPTED invites: when the registration link expires (5 days from acceptedAt) */
  inProcessExpiresAt?: string | null;
  /** For ACCEPTED invites: whether a user has registered with this invite's email */
  hasRegisteredUser?: boolean;
}

export interface Me {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  email: string;
}

type ExistingUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  photoUrl: string | null;
};

/** Same id Vercel/server logs use — header wins, body.requestId on JSON errors. */
function apiTraceRef(res: Response, body: unknown): string | null {
  const h = res.headers.get("x-request-id");
  if (h && h.trim().length > 0) return h.trim();
  if (body && typeof body === "object" && "requestId" in body) {
    const v = (body as { requestId: unknown }).requestId;
    if (typeof v === "string" && v.trim().length > 0) return v.trim();
  }
  return null;
}

// ── Relationship options ──────────────────────────────────────────────────────

export const RELATIONSHIPS = [
  { value: "parent",  label: "Parent",  color: "#7c3aed" },
  { value: "child",   label: "Child",   color: "#7c3aed" },
  { value: "sibling", label: "Sibling", color: "#0891b2" },
  { value: "spouse",  label: "Spouse",  color: "#be185d" },
  { value: "so",      label: "S.O.",    color: "#be185d" },
  { value: "frnd",    label: "Friend",  color: "#6366f1" },
  { value: "other",   label: "Other",   color: "#78716c" },
] as const;

function RelationshipPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const selected = RELATIONSHIPS.find((r) => r.value === value);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "flex", alignItems: "center", gap: "5px",
          padding: "3px 10px", borderRadius: "999px",
          border: selected ? `1px solid ${selected.color}55` : "1px dashed #c4b5fd",
          background: selected ? `${selected.color}12` : "transparent",
          color: selected ? selected.color : "#a78bfa",
          fontSize: "12px", fontWeight: 700, cursor: "pointer",
          transition: "all 0.12s",
        }}
      >
        {selected ? selected.label : "＋ relationship"}
        {selected && (
          <span
            onClick={(e) => { e.stopPropagation(); onChange(""); }}
            style={{ fontSize: "11px", opacity: 0.65, marginLeft: "1px", lineHeight: 1 }}
          >×</span>
        )}
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 200,
          background: "white", borderRadius: "12px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.16)",
          border: "1px solid #ede9fe",
          padding: "10px",
          display: "flex", flexWrap: "wrap", gap: "6px",
          width: "210px",
        }}>
          {RELATIONSHIPS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => { onChange(r.value); setOpen(false); }}
              style={{
                padding: "4px 11px", borderRadius: "999px",
                border: `1px solid ${r.color}44`,
                background: value === r.value ? r.color : `${r.color}12`,
                color: value === r.value ? "white" : r.color,
                fontSize: "12px", fontWeight: 700, cursor: "pointer",
                transition: "all 0.12s",
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STATUS_CONFIG = {
  PENDING:    { label:"Pending",    icon:Clock,        color:"#f59e0b", bg:"#fffbeb", border:"#fde68a" },
  ACCEPTED:   { label:"Verifying", icon:CheckCircle,  color:"#0891b2", bg:"#f0f9ff", border:"#bae6fd" },
  IN_PROCESS: { label:"In process", icon:Clock,       color:"#0891b2", bg:"#f0f9ff", border:"#bae6fd" },
  REGISTERED: { label:"Joined",    icon:CheckCircle,  color:"#16a34a", bg:"#f0fdf4", border:"#bbf7d0" },
  EXPIRED:    { label:"Expired",   icon:XCircle,      color:"#dc2626", bg:"#fef2f2", border:"#fecaca" },
  CANCELLED:  { label:"Cancelled", icon:AlertCircle,  color:"#78716c", bg:"#fafaf9", border:"#e7e5e4" },
};

/** Determine display status for an invite */
function resentTooltip(invite: Invite): string {
  const when = new Date(invite.lastSentAt ?? invite.createdAt);
  const date = when.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const time = when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `Resent ${invite.sendCount ?? 2} times, last ${date}, ${time}`;
}

function resentWaitTooltip(invite: Invite): string {
  const mins = inviteResendWaitMinutes(inviteResendWaitMs(invite));
  return `Just sent, you can resend in ${mins} min`;
}

function getInviteDisplayStatus(invite: Invite): keyof typeof STATUS_CONFIG {
  if (invite.status === "ACCEPTED") {
    // If hasRegisteredUser is true, treat as REGISTERED
    if (invite.hasRegisteredUser) return "REGISTERED";
    // Otherwise it's in-process
    return "IN_PROCESS";
  }
  return invite.status;
}

// ── Confirm modal (portalled to document.body) ────────────────────────────────

function ConfirmModal({
  recipientName,
  recipientEmail,
  relationship,
  inviteKind,
  youthAge,
  sender,
  inviteEmail,
  onConfirm,
  onCancel,
  sending,
}: {
  recipientName: string;
  recipientEmail: string;
  relationship: string;
  inviteKind: InviteKind;
  youthAge?: FamilyYouthAgeGroup;
  sender: Me;
  inviteEmail: InviteEmailPreview;
  onConfirm: () => void;
  onCancel: () => void;
  sending: boolean;
}) {
  const initials = `${sender.firstName[0]}${sender.lastName[0]}`.toUpperCase();

  const modal = (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        position:"fixed", inset:0, zIndex:9999,
        background:"rgba(30,27,75,0.6)", backdropFilter:"blur(4px)",
        display:"flex", alignItems:"center", justifyContent:"center", padding:"24px",
      }}
    >
      <div style={{ background:"white", borderRadius:"22px", width:"100%", maxWidth:"420px", boxShadow:"0 24px 64px rgba(0,0,0,0.35)", overflow:"hidden" }}>

        {/* Header */}
        <div style={{ background:"linear-gradient(135deg,#7c3aed,#c026d3)", padding:"20px 24px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div>
            <p style={{ fontSize:"17px", fontWeight:800, color:"white", margin:0 }}>Review &amp; Confirm</p>
            <p style={{ fontSize:"13px", color:"rgba(255,255,255,0.75)", margin:"2px 0 0" }}>Confirm to send this invite</p>
          </div>
          <button onClick={onCancel} style={{ background:"rgba(255,255,255,0.2)", border:"none", borderRadius:"50%", width:32, height:32, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <X style={{ width:16, height:16, color:"white" }} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding:"24px" }}>

          {/* To / From / Subject / Relationship */}
          <div style={{ background:"#f8f7ff", borderRadius:"12px", padding:"14px 16px", marginBottom:"20px", border:"1px solid #ede9fe" }}>
            {([
              ["To",      recipientName ? `${recipientName} <${recipientEmail}>` : recipientEmail],
              ["From",    inviteEmail.from],
              ["Subject", inviteEmail.subject],
              ["Invite type", inviteKindLabel(inviteKind)],
              ...(relationship && inviteKind === "family"
                ? [["Relationship", RELATIONSHIPS.find((r) => r.value === relationship)?.label ?? relationship]]
                : []),
            ] as [string, string][]).map(([lbl, val], i, arr) => (
              <div key={lbl} style={{ fontSize:"13px", marginBottom: i < arr.length - 1 ? "7px" : 0 }}>
                <span style={{ fontWeight:700, color:"#374151", display:"inline-block", minWidth:52 }}>{lbl}:</span>
                <span style={{ color:"#1e1b4b" }}>{val}</span>
              </div>
            ))}
          </div>

          {/* Sender photo */}
          <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:"8px", marginBottom:"20px" }}>
            <p style={{ fontSize:"12px", fontWeight:700, color:"#7c3aed", textTransform:"uppercase", letterSpacing:"0.06em", margin:0 }}>Photo they will see</p>
            <div style={{ width:80, height:80, borderRadius:"50%", overflow:"hidden", border:"3px solid #ede9fe", background:"linear-gradient(135deg,#7c3aed,#c026d3)", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 6px 24px rgba(124,58,237,0.22)" }}>
              {sender.photoUrl
                ? <img src={sender.photoUrl} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                : <span style={{ fontSize:"22px", fontWeight:800, color:"white" }}>{initials}</span>}
            </div>
            <p style={{ fontSize:"13px", fontWeight:600, color:"#44403c", margin:0 }}>{sender.firstName} {sender.lastName}</p>
          </div>

          {/* Checklist */}
          <div style={{ background:"#f0fdf4", borderRadius:"10px", padding:"12px 14px", marginBottom:"20px", border:"1px solid #bbf7d0" }}>
            {confirmChecklist(inviteKind, youthAge).map((line, i, arr) => (
              <div key={i} style={{ display:"flex", gap:"8px", marginBottom: i < arr.length - 1 ? "5px" : 0 }}>
                <span style={{ fontSize:"12px", color:"#16a34a", fontWeight:700 }}>✓</span>
                <span style={{ fontSize:"13px", color:"#166534" }}>{line}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div style={{ display:"flex", gap:"10px" }}>
            <button onClick={onCancel} disabled={sending} style={{ flex:1, height:"44px", border:"1.5px solid #e7e5e4", borderRadius:"12px", background:"white", cursor:"pointer", fontSize:"14px", fontWeight:600, color:"#78716c" }}>
              Cancel
            </button>
            <button onClick={onConfirm} disabled={sending} style={{ flex:2, height:"44px", border:"none", borderRadius:"12px", cursor:"pointer", background:"linear-gradient(135deg,#7c3aed,#c026d3)", color:"white", fontSize:"15px", fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center", gap:"8px", opacity: sending ? 0.75 : 1, boxShadow:"0 6px 20px rgba(124,58,237,0.3)" }}>
              <Send style={{ width:16, height:16 }} />
              {sending ? "Sending…" : "Send Invite"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}

function InviteSentToast({ inviteeName }: { inviteeName: string }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="invite-sent-toast" role="status" aria-live="polite">
      <CheckCircle style={{ width: 20, height: 20, flexShrink: 0, color: "#16a34a" }} />
      <span>
        Invite sent to <strong>{inviteeName}</strong>
      </span>
    </div>,
    document.body,
  );
}

function resetInviteCompose(setters: {
  setRecipientName: (v: string) => void;
  setRecipientEmail: (v: string) => void;
  setRelationship: (v: string) => void;
  setInviteKind: (v: InviteKind | null) => void;
  setYouthAge: (v: FamilyYouthAgeGroup) => void;
  setStewardDeclaration: (v: boolean) => void;
  setEmailError: (v: string) => void;
}) {
  setters.setRecipientName("");
  setters.setRecipientEmail("");
  setters.setRelationship("");
  setters.setInviteKind(null);
  setters.setYouthAge("under_13");
  setters.setStewardDeclaration(false);
  setters.setEmailError("");
}

// ── Main client component ─────────────────────────────────────────────────────

export default function InviteClient({
  me,
  isAdmin = false,
  inviteEmail,
}: {
  me: Me;
  isAdmin?: boolean;
  inviteEmail: InviteEmailPreview;
}) {
  const router = useRouter();
  const composeCardRef = useRef<HTMLDivElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  // ── state ──
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [inviteFormOpen, setInviteFormOpen] = useState(false);
  const [recipientName,    setRecipientName]    = useState("");
  const [recipientEmail,   setRecipientEmail]   = useState("");
  const [relationship,     setRelationship]     = useState("");
  const [inviteKind,       setInviteKind]       = useState<InviteKind | null>(null);
  const [successToast,     setSuccessToast]     = useState<string | null>(null);
  const [youthAge,         setYouthAge]         = useState<FamilyYouthAgeGroup>("under_13");
  const [stewardDeclaration, setStewardDeclaration] = useState(false);
  const [emailError,       setEmailError]       = useState("");
  const [resendNote,       setResendNote]       = useState("");
  const [showModal,        setShowModal]        = useState(false);
  const [showConnectionModal, setShowConnectionModal] = useState(false);
  const [showTrustModal,   setShowTrustModal]   = useState(false);
  const [sending,          setSending]          = useState(false);
  const [sendResult,       setSendResult]       = useState<{
    type: "success" | "error";
    msg: string;
    inviteeName?: string;
    traceRef?: string;
  } | null>(null);
  const [invites,          setInvites]          = useState<Invite[]>([]);
  const [loadingInvites,   setLoadingInvites]   = useState(true);
  const [actioning,        setActioning]        = useState<string | null>(null);
  const [confirmDelete,    setConfirmDelete]    = useState<string | null>(null); // invite id pending delete confirm
  const [targetUser,       setTargetUser]       = useState<ExistingUser | null>(null);
  const [trustCandidates,  setTrustCandidates]  = useState<ExistingUser[]>([]);
  const [inviteListError,  setInviteListError]  = useState<string | null>(null);
  const [requestingReset,  setRequestingReset]  = useState<string | null>(null); // invite id being reset
  const [canRequestReset,  setCanRequestReset]  = useState(true);
  const [nextResetAvailable, setNextResetAvailable] = useState<string | null>(null);

  // ── derived values — computed BEFORE any handler that references them ──
  const hasEmail      = recipientEmail.includes("@");
  const kindSelected  = inviteKind !== null;
  const canSend       =
    kindSelected &&
    hasEmail &&
    (inviteKind === "family_youth"
      ? youthAge === "over_18" || stewardDeclaration
      : inviteKind === "family"
        ? !!relationship
        : true);
  const senderInitials = `${me.firstName[0]}${me.lastName[0]}`.toUpperCase();
  const subject       = inviteEmail.subject;
  const kindMeta      = inviteKind ? INVITE_KINDS.find((k) => k.id === inviteKind) : undefined;
  const visibleInvites = useMemo(() => dedupeSentInvites(invites), [invites]);
  const pendingCount  = visibleInvites.filter((i) => i.status === "PENDING").length;
  const joinedCount = visibleInvites.filter(
    (i) => i.status === "REGISTERED" || i.hasRegisteredUser,
  ).length;

  // ── handlers ──
  const loadInvites = () => {
    setLoadingInvites(true);
    setInviteListError(null);
    return fetch("/api/invite", { credentials: "include", cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          setInvites([]);
          const trace = apiTraceRef(r, data);
          const base = data.error ?? "Could not load your invites";
          console.warn("[amihuman] GET /api/invite failed — paste supportRef in Vercel Logs search", {
            status: r.status,
            supportRef: trace ?? undefined,
            error: base,
          });
          setInviteListError(trace ? `${base}\n\nSupport ref: ${trace}` : base);
          return;
        }
        setInvites(data.invites ?? []);
      })
      .catch(() => {
        setInvites([]);
        setInviteListError("Could not load your invites — check your connection.");
      })
      .finally(() => setLoadingInvites(false));
  };

  useEffect(() => { loadInvites(); }, []);

  useEffect(() => {
    if (!successToast) return;
    const t = window.setTimeout(() => setSuccessToast(null), 2000);
    return () => window.clearTimeout(t);
  }, [successToast]);

  const handleCancel = async (id: string) => {
    setActioning(id);
    const res = await fetch(`/api/invite/manage/${id}`, { method: "PATCH", credentials: "include" });
    if (res.ok) {
      setInvites((prev) =>
        prev.map((inv) => (inv.id === id ? { ...inv, status: "CANCELLED" } : inv)),
      );
    }
    setActioning(null);
  };

  const handleResend = (invite: Invite) => {
    const form = inviteFormFromStored(invite);
    setRecipientName("");
    setRecipientEmail(invite.recipientEmail);
    setRelationship(form.relationship);
    setInviteKind(form.kind);
    setYouthAge(form.youthAge);
    setStewardDeclaration(form.stewardDeclaration);
    setEmailError("");
    setSendResult(null);
    setResendNote("Loaded from this invite. Change the email if it moved, then review and send.");
    setInviteFormOpen(true);
    window.setTimeout(() => {
      composeCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      emailInputRef.current?.focus();
    }, 80);
  };

  const handleRequestReset = async (inviteId: string) => {
    setRequestingReset(inviteId);
    try {
      const res = await fetch("/api/invite/reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId }),
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        await loadInvites();
        await loadResetCooldown();
      } else {
        alert(data.error || "Failed to request reset");
      }
    } catch {
      alert("Failed to request reset");
    } finally {
      setRequestingReset(null);
    }
  };

  const loadResetCooldown = async () => {
    try {
      const res = await fetch("/api/invite/reset-request", { credentials: "include" });
      const data = await res.json();
      setCanRequestReset(data.canRequest ?? true);
      setNextResetAvailable(data.nextResetAvailable ?? null);
    } catch {
      // Ignore error, default to allowing
    }
  };

  useEffect(() => { loadResetCooldown(); }, []);

  const handleDelete = async (id: string) => {
    const target = invites.find((inv) => inv.id === id);
    const key = target?.recipientEmail.trim().toLowerCase() ?? "";
    const ids = target
      ? invites
          .filter((inv) => {
            if (inv.recipientEmail.trim().toLowerCase() !== key) return false;
            if (inv.status === "REGISTERED" || inv.hasRegisteredUser) return false;
            if (inv.status === "ACCEPTED" && !inv.hasRegisteredUser) return false;
            return true;
          })
          .map((inv) => inv.id)
      : [id];
    setActioning(id);
    setConfirmDelete(null);
    await Promise.all(
      ids.map((inviteId) =>
        fetch(`/api/invite/manage/${encodeURIComponent(inviteId)}`, {
          method: "DELETE",
          credentials: "include",
        }),
      ),
    );
    await loadInvites();
    setActioning(null);
  };

  const handleReviewClick = async () => {
    if (!inviteKind) {
      setEmailError("Choose who you're inviting first.");
      return;
    }
    if (!hasEmail) {
      setEmailError("Please enter a valid email address first.");
      return;
    }
    if (inviteKind === "family" && !relationship) {
      setEmailError("Please choose how they are related to you (for example parent, sibling, or spouse).");
      return;
    }
    if (inviteKind === "family_youth" && youthAge !== "over_18" && !stewardDeclaration) {
      setEmailError(STEWARD_DECLARATION_LABEL);
      return;
    }
    setEmailError("");
    setSending(true);
    try {
      const lookupRes = await fetch("/api/users/lookup-by-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: recipientEmail }),
      });
      const lookupData = await lookupRes.json();

      if (!lookupRes.ok) {
        const trace = apiTraceRef(lookupRes, lookupData);
        console.warn("[amihuman] POST /api/users/lookup-by-email failed — paste supportRef in Vercel Logs search", {
          status: lookupRes.status,
          supportRef: trace ?? undefined,
          error: lookupData.error,
        });
        setSendResult({
          type: "error",
          msg: lookupData.error ?? "Unable to check this email",
          ...(trace ? { traceRef: trace } : {}),
        });
        return;
      }

      if (!lookupData.user) {
        setShowModal(true);
        return;
      }

      // System accounts are excluded from Trust Unit wedge UX — still allow normal connection invite flow.
      const lookupEligible =
        lookupData.humanTrustEligible ??
        lookupData.trustUnitEligible ??
        true;
      if (lookupEligible === false) {
        setTargetUser(lookupData.user);
        setShowConnectionModal(true);
        return;
      }

      const trustRes = await fetch("/api/trust/check-opportunity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentUserId: me.id,
          targetUserId: lookupData.user.id,
        }),
      });
      const trustData = await trustRes.json();

      if (trustRes.ok && trustData.canFormTrustUnit) {
        setTargetUser(lookupData.user);
        setTrustCandidates(trustData.members ?? []);
        setShowTrustModal(true);
        return;
      }

      setTargetUser(lookupData.user);
      setShowConnectionModal(true);
    } catch {
      setSendResult({ type:"error", msg:"Network error — please try again." });
    } finally {
      setSending(false);
    }
  };

  const handleConfirmSend = async () => {
    if (!inviteKind) return;
    setSending(true);
    setSendResult(null);
    try {
      const res = await fetch("/api/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          recipientEmail,
          relationship: defaultRelationshipForKind(inviteKind, relationship),
          inviteIntent: inviteIntentForKind(inviteKind, { relationship, youthAge }),
          inviteeAgeBracket:
            inviteKind === "family_youth"
              ? inviteeAgeBracketForYouth(youthAge)
              : "adult",
          stewardDeclaration:
            inviteKind === "family_youth" && youthAge !== "over_18"
              ? stewardDeclaration
              : false,
        }),
      });

      let data: {
        error?: string;
        inviteId?: string;
        success?: boolean;
        recipientEmail?: string;
        requestId?: string;
      } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      setShowModal(false);

      const postTrace = apiTraceRef(res, data);

      // Always sync list after POST — including 502 (invite saved, mail failed) and odd proxies.
      await loadInvites();

      if (res.ok) {
        const inviteeName = recipientName.trim() || recipientEmail;
        setSuccessToast(inviteeName);
        resetInviteCompose({
          setRecipientName,
          setRecipientEmail,
          setRelationship,
          setInviteKind,
          setYouthAge,
          setStewardDeclaration,
          setEmailError,
        });
        setResendNote("");
      } else if (res.status === 502 && data.inviteId) {
        console.warn("[amihuman] POST /api/invite email path failed (invite saved)", {
          status: res.status,
          supportRef: postTrace ?? undefined,
        });
        setSendResult({
          type: "error",
          msg:
            data.error ??
            "Invite saved but email failed — check RESEND. The invite appears below.",
          ...(postTrace ? { traceRef: postTrace } : {}),
        });
        resetInviteCompose({
          setRecipientName,
          setRecipientEmail,
          setRelationship,
          setInviteKind,
          setYouthAge,
          setStewardDeclaration,
          setEmailError,
        });
        setResendNote("");
      } else {
        console.warn("[amihuman] POST /api/invite failed — paste supportRef in Vercel Logs search", {
          status: res.status,
          supportRef: postTrace ?? undefined,
          error: data.error,
        });
        setSendResult({
          type: "error",
          msg: data.error ?? "Failed to send invite",
          ...(postTrace ? { traceRef: postTrace } : {}),
        });
      }
    } catch {
      setShowModal(false);
      await loadInvites();
      setSendResult({ type: "error", msg: "Network error — please try again." });
    } finally {
      setSending(false);
    }
  };

  const handleCreateConnection = async () => {
    if (!targetUser) return;
    setSending(true);
    try {
      const res = await fetch("/api/connections/create-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetUserId: targetUser.id }),
      });
      const data = await res.json();
      setShowConnectionModal(false);
      if (!res.ok) {
        const msg =
          data.code === "ADMIN_NOT_HUMAN_TRUST_ELIGIBLE" && typeof data.error === "string"
            ? data.error
            : (data.error ?? "Failed to send connection request");
        setSendResult({ type:"error", msg });
        return;
      }
      setSendResult({ type:"success", msg:"Connection request sent", inviteeName:`${targetUser.firstName} ${targetUser.lastName}` });
      void router.refresh();
      setRecipientName("");
      setRecipientEmail("");
      setTargetUser(null);
    } catch {
      setSendResult({ type:"error", msg:"Network error — please try again." });
    } finally {
      setSending(false);
    }
  };

  const handleCreateTrustUnit = async () => {
    setSending(true);
    try {
      const memberIds = trustCandidates.map((member) => member.id);
      const res = await fetch("/api/trust/create-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ memberIds, createdBy: me.id }),
      });
      const data = await res.json();
      setShowTrustModal(false);
      if (!res.ok) {
        const msg =
          data.code === "ADMIN_NOT_HUMAN_TRUST_ELIGIBLE" && typeof data.error === "string"
            ? data.error
            : (data.error ?? "Failed to create Trust Unit request");
        setSendResult({ type:"error", msg });
        return;
      }
      setSendResult({ type:"success", msg:"Trust Unit request sent", inviteeName:trustCandidates.map((member) => member.firstName).join(" · ") });
      void router.refresh();
      setRecipientName("");
      setRecipientEmail("");
      setTrustCandidates([]);
    } catch {
      setSendResult({ type:"error", msg:"Network error — please try again." });
    } finally {
      setSending(false);
    }
  };

  // ── render ──
  return (
    <>
      {/* Modal portalled to body so it's never clipped */}
      {successToast && <InviteSentToast inviteeName={successToast} />}

      {showModal && inviteKind && (
        <ConfirmModal
          recipientName={recipientName}
          recipientEmail={recipientEmail}
          relationship={relationship}
          inviteKind={inviteKind}
          youthAge={inviteKind === "family_youth" ? youthAge : undefined}
          sender={me}
          inviteEmail={inviteEmail}
          onConfirm={handleConfirmSend}
          onCancel={() => setShowModal(false)}
          sending={sending}
        />
      )}

      {showConnectionModal && targetUser && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowConnectionModal(false); }}
          style={{ position:"fixed", inset:0, zIndex:9999, background:"rgba(30,27,75,0.6)", backdropFilter:"blur(4px)", display:"flex", alignItems:"center", justifyContent:"center", padding:"24px" }}
        >
          <div style={{ background:"white", borderRadius:"22px", width:"100%", maxWidth:"420px", boxShadow:"0 24px 64px rgba(0,0,0,0.35)", padding:"24px" }}>
            <h2 style={{ fontSize:"18px", fontWeight:800, color:"#1c1917", margin:0 }}>Member already exists</h2>
            <p style={{ fontSize:"14px", color:"#78716c", lineHeight:1.6, margin:"10px 0 18px" }}>
              {targetUser.firstName} is already on AMIHUMAN.NET. Send a connection request instead?
            </p>
            <div style={{ display:"flex", alignItems:"center", gap:"12px", padding:"12px", background:"#faf5ff", border:"1px solid #ede9fe", borderRadius:"14px", marginBottom:"18px" }}>
              <div style={{ width:"44px", height:"44px", borderRadius:"50%", overflow:"hidden", background:"linear-gradient(135deg,#7c3aed,#c026d3)", display:"flex", alignItems:"center", justifyContent:"center", color:"white", fontWeight:800 }}>
                {targetUser.photoUrl
                  ? <img src={targetUser.photoUrl} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                  : `${targetUser.firstName[0] ?? ""}${targetUser.lastName[0] ?? ""}`.toUpperCase()}
              </div>
              <div>
                <div style={{ fontSize:"14px", fontWeight:800, color:"#1c1917" }}>{targetUser.firstName} {targetUser.lastName}</div>
                <div style={{ fontSize:"12px", color:"#78716c" }}>{targetUser.email}</div>
              </div>
            </div>
            <div style={{ display:"flex", gap:"10px" }}>
              <button onClick={() => setShowConnectionModal(false)} disabled={sending} style={{ flex:1, height:"44px", border:"1px solid #e7e5e4", borderRadius:"12px", background:"white", color:"#78716c", fontWeight:700, cursor:"pointer" }}>Cancel</button>
              <button onClick={handleCreateConnection} disabled={sending} style={{ flex:1, height:"44px", border:"none", borderRadius:"12px", background:"linear-gradient(135deg,#7c3aed,#c026d3)", color:"white", fontWeight:800, cursor:"pointer", opacity:sending ? 0.7 : 1 }}>{sending ? "Sending…" : "Send Connection"}</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showTrustModal && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowTrustModal(false); }}
          style={{ position:"fixed", inset:0, zIndex:9999, background:"rgba(30,27,75,0.6)", backdropFilter:"blur(4px)", display:"flex", alignItems:"center", justifyContent:"center", padding:"24px" }}
        >
          <div style={{ background:"white", borderRadius:"22px", width:"100%", maxWidth:"460px", boxShadow:"0 24px 64px rgba(0,0,0,0.35)", overflow:"hidden" }}>
            <TrustUnitModal
              members={trustCandidates}
              sending={sending}
              onConfirm={handleCreateTrustUnit}
              onFallback={() => {
                setShowTrustModal(false);
                setShowConnectionModal(!!targetUser);
              }}
            />
          </div>
        </div>,
        document.body
      )}

      <div style={{ display:"flex", flexDirection:"column", gap:"14px" }}>

        {/* Bridges hero → invite flow — amber warning strip (same tone as dashboard alerts) */}
        <div
          role="region"
          aria-label="Privacy by design"
          style={{
            width: "100%",
            boxSizing: "border-box",
            borderRadius: 12,
            padding: "12px 16px",
            border: "1px solid #fde68a",
            background: "#fffbeb",
          }}
        >
          <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:12 }}>
            <div style={{ flex:1, minWidth:0 }}>
              <p
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: "#c2410c",
                  margin: "0 0 8px",
                  letterSpacing: "-0.02em",
                }}
              >
                🔒 Privacy By Design
              </p>
              <p style={{ fontSize: 13, color: "#57534e", margin: 0, lineHeight: 1.6 }}>
                Your invite works through recognition and trust. Your name is never revealed in the invite email — only
                your photo is shared — so the recipient must identify you before joining your network, making identity the key
                to accepting your invitation.
              </p>
            </div>
            <button
              type="button"
              aria-expanded={howItWorksOpen}
              aria-controls="invite-how-it-works"
              onClick={() => setHowItWorksOpen((open) => !open)}
              style={{
                flexShrink: 0,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                marginTop: 1,
                padding: "4px 2px",
                border: "none",
                background: "transparent",
                color: "#c2410c",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              How it works
              <ChevronRight
                aria-hidden
                style={{
                  width: 14,
                  height: 14,
                  transition: "transform 0.15s ease",
                  transform: howItWorksOpen ? "rotate(90deg)" : "none",
                }}
              />
            </button>
          </div>
          {howItWorksOpen ? (
            <div id="invite-how-it-works" style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #fde68a" }}>
              {[
                { title:"Choose Who You're Inviting", desc:"Friend, family member, child/teen/adult child, trusted adult, or work colleague — each path works differently." },
                { title:"They Receive Your Photo Only", desc:"Your photo is sent but NOT your name — they must identify you." },
                { title:"They Type Your Name to Unlock", desc:"3 wrong guesses and the invite expires automatically." },
                { title:"They Create Their Account", desc:"They join with the right connection for the invite type you chose." },
              ].map((step, i) => (
                <div key={step.title} style={{ display:"flex", alignItems:"flex-start", gap:12, marginBottom: i < 3 ? 12 : 0 }}>
                  <span style={{ width:24, height:24, borderRadius:"50%", flexShrink:0, background:"linear-gradient(135deg,#7c3aed,#c026d3)", color:"white", fontSize:12, fontWeight:800, display:"flex", alignItems:"center", justifyContent:"center" }}>{i + 1}</span>
                  <div style={{ minWidth:0, paddingTop: 1 }}>
                    <p style={{ fontSize:13, fontWeight:700, color:"#1c1917", margin:"0 0 2px" }}>{step.title}</p>
                    <p style={{ fontSize:13, color:"#57534e", margin:0, lineHeight:1.5 }}>{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div>
            {sendResult?.type === "error" && (
              <div style={{ padding:"12px 14px", borderRadius:"10px", fontSize:"14px", marginBottom:"14px", background:"#fef2f2", borderLeft:"4px solid #dc2626", color:"#dc2626" }}>
                <div>{sendResult.msg}</div>
                {sendResult.traceRef ? (
                  <div
                    style={{
                      marginTop: "10px",
                      fontSize: "12px",
                      fontFamily: "ui-monospace, monospace",
                      color: "#991b1b",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-all",
                      userSelect: "all",
                    }}
                  >
                    Support ref: {sendResult.traceRef}
                  </div>
                ) : null}
              </div>
            )}
            {inviteListError && (
              <div style={{ padding:"12px 14px", borderRadius:"10px", fontSize:"14px", marginBottom:"14px", background:"#fef2f2", borderLeft:"4px solid #dc2626", color:"#dc2626", whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
                {inviteListError}
              </div>
            )}

            <div ref={composeCardRef} style={{ borderRadius:"20px", border:"1px solid #e5e7eb", overflow:"hidden", boxShadow:"0 4px 28px rgba(0,0,0,0.09)", width:"100%" }}>
              <button
                type="button"
                aria-expanded={inviteFormOpen}
                aria-controls="invite-compose-form"
                onClick={() => setInviteFormOpen((open) => !open)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "14px 18px",
                  border: "none",
                  borderBottom: inviteFormOpen ? "1px solid #ede9fe" : "none",
                  background: "#f8f7ff",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span style={{ width:26, height:26, borderRadius:"7px", background:"linear-gradient(135deg,#7c3aed,#c026d3)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  <span style={{ fontSize:"12px" }}>🌳</span>
                </span>
                <span style={{ flex:1, minWidth:0, fontSize:"14px", fontWeight:700, color:"#1e1b4b" }}>The Trust Project · Invite someone</span>
                <ChevronRight
                  aria-hidden
                  style={{
                    width: 16,
                    height: 16,
                    color: "#7c3aed",
                    flexShrink: 0,
                    transition: "transform 0.15s ease",
                    transform: inviteFormOpen ? "rotate(90deg)" : "none",
                  }}
                />
              </button>
              {inviteFormOpen ? (
              <div id="invite-compose-form">

              {/* Email chrome header */}
              <div style={{ background:"#f8f7ff", borderBottom:"1px solid #ede9fe" }}>

                <div style={{ padding:"12px 18px 0", display:"flex", alignItems:"center", gap:"8px" }}>
                  <div style={{ width:26, height:26, borderRadius:"7px", background:"linear-gradient(135deg,#7c3aed,#c026d3)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                    <span style={{ fontSize:"12px" }}>🌳</span>
                  </div>
                  <span style={{ fontSize:"13px", fontWeight:700, color:"#1e1b4b", wordBreak:"break-word" }}>{inviteEmail.from}</span>
                </div>

                <div style={{ display:"flex", alignItems:"center", borderTop:"1px solid #ede9fe", margin:"10px 0 0", padding:"10px 18px" }}>
                  <span style={{ fontSize:"13px", fontWeight:700, color:"#374151", minWidth:58, flexShrink:0 }}>To:</span>
                  <input
                    type="text"
                    placeholder="Their name (e.g. Jane Smith)"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    style={{ flex:1, border:"none", outline:"none", background:"transparent", fontSize:"14px", color:"#1c1917", fontWeight:600 }}
                  />
                </div>

                <div style={{ display:"flex", alignItems:"center", borderTop:"1px solid #ede9fe", padding:"10px 18px" }}>
                  <span style={{ fontSize:"13px", fontWeight:700, color:"#374151", minWidth:58, flexShrink:0 }}>Email:</span>
                  <input
                    ref={emailInputRef}
                    type="email"
                    placeholder="jane@example.com"
                    value={recipientEmail}
                    onChange={(e) => { setRecipientEmail(e.target.value); setSendResult(null); setEmailError(""); }}
                    style={{ flex:1, border:"none", outline:"none", background:"transparent", fontSize:"14px", color:"#1c1917" }}
                  />
                </div>

                <div style={{ display:"flex", alignItems:"center", borderTop:"1px solid #ede9fe", padding:"10px 18px" }}>
                  <span style={{ fontSize:"13px", fontWeight:700, color:"#374151", minWidth:58, flexShrink:0 }}>Subject:</span>
                  <span style={{ fontSize:"13px", color:"#374151" }}>{subject}</span>
                </div>
                {resendNote ? (
                  <p style={{ margin:0, padding:"0 18px 12px", fontSize:"12px", color:"#6d28d9", lineHeight:1.45 }}>
                    {resendNote}
                  </p>
                ) : null}

                <div style={{ borderTop:"1px solid #ede9fe", padding:"14px 18px" }}>
                  <p style={{ fontSize:"13px", fontWeight:700, color:"#374151", margin:"0 0 10px" }}>
                    {WHO_ARE_YOU_INVITING_HEADING}
                  </p>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:"6px", marginBottom:"12px" }}>
                    {INVITE_KINDS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setInviteKind(opt.id);
                          setStewardDeclaration(false);
                          if (opt.id === "friend") setRelationship("frnd");
                          else if (opt.id !== "family") setRelationship("");
                        }}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "999px",
                          border: inviteKind === opt.id ? "1px solid #7c3aed" : "1px solid #e7e5e4",
                          background: inviteKind === opt.id ? "#ede9fe" : "white",
                          color: inviteKind === opt.id ? "#6d28d9" : "#57534e",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                          textTransform: "none",
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {!kindSelected && (
                    <p style={{ fontSize:"12px", color:"#a8a29e", margin:0, lineHeight:1.45 }}>
                      Select an invite type to open the preview and send.
                    </p>
                  )}
                </div>
              </div>

              {kindSelected && inviteKind && (
                <div className="invite-compose-reveal">
                  <div style={{ background:"#f8f7ff", borderBottom:"1px solid #ede9fe", padding:"14px 18px" }}>
                  {kindMeta && (
                    <p style={{ fontSize:"12px", color:"#57534e", margin:"0 0 12px", lineHeight:1.55 }}>
                      {kindMeta.description}
                    </p>
                  )}
                  {inviteKind === "family_youth" && (
                    <div style={{ background:"#fffbeb", border:"1px solid #fde68a", borderRadius:"10px", padding:"12px 14px", marginBottom:"12px" }}>
                      <p style={{ fontSize:"12px", fontWeight:700, color:"#78350f", margin:"0 0 8px" }}>Age Group</p>
                      <div style={{ display:"flex", gap:"6px", flexWrap:"wrap", marginBottom:"12px" }}>
                        {FAMILY_YOUTH_AGE_GROUPS.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              setYouthAge(g.id);
                              if (g.id === "over_18") setStewardDeclaration(false);
                            }}
                            style={{
                              padding: "4px 12px",
                              borderRadius: "999px",
                              border: youthAge === g.id ? "1px solid #7c3aed" : "1px solid #e7e5e4",
                              background: youthAge === g.id ? "#ede9fe" : "white",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              textTransform: "none",
                            }}
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                      {youthAge === "over_18" ? (
                        <p style={{ fontSize:"12px", color:"#57534e", margin:0, lineHeight:1.5 }}>
                          {ADULT_CHILD_NOTE}
                        </p>
                      ) : (
                        <>
                          <p style={{ fontSize:"12px", color:"#92400e", margin:"0 0 10px", lineHeight:1.5 }}>
                            {MINOR_BOUNDARIES_NOTE}
                          </p>
                          <label style={{ display:"flex", gap:"8px", alignItems:"flex-start", cursor:"pointer", fontSize:"13px", color:"#44403c", lineHeight:1.5 }}>
                            <input
                              type="checkbox"
                              checked={stewardDeclaration}
                              onChange={(e) => setStewardDeclaration(e.target.checked)}
                              style={{ marginTop:"3px" }}
                            />
                            <span>{STEWARD_DECLARATION_LABEL}</span>
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  {inviteKind === "business" && (
                    <p style={{ fontSize:"12px", color:"#57534e", margin:"0 0 8px", lineHeight:1.55, fontStyle:"italic" }}>
                      {BUSINESS_WORKSPACE_NOTE}
                    </p>
                  )}
                  {inviteKind === "family" && (
                    <div style={{ display:"flex", alignItems:"center", gap:"8px", flexWrap:"wrap" }}>
                      <span style={{ fontSize:"12px", fontWeight:700, color:"#57534e" }}>How Are You Related?</span>
                      <RelationshipPicker value={relationship} onChange={setRelationship} />
                    </div>
                  )}
                  </div>

              {/* Email body */}
              <div style={{ background:"white", padding:"28px 24px", textAlign:"center" }}>
                <p style={{ fontSize:"11px", fontWeight:800, letterSpacing:"0.04em", color:"#7c3aed", margin:"0 0 10px", textTransform:"uppercase" }}>
                  {inviteEmail.brandMark}
                </p>
                <p style={{ fontSize:"18px", fontWeight:700, color:"#1e1b4b", margin:"0 0 8px" }}>
                  {inviteEmail.headline}
                </p>
                <p style={{ fontSize:"14px", color:"#6b7280", margin:"0 0 22px", lineHeight:1.6 }}>
                  {inviteEmail.intro}{" "}
                  <strong style={{ color:"#1e1b4b" }}>{inviteEmail.prompt}</strong>
                </p>

                <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:"10px", marginBottom:"18px" }}>
                  <div style={{ width:110, height:110, borderRadius:"50%", overflow:"hidden", border:"4px solid #ede9fe", background:"linear-gradient(135deg,#7c3aed,#c026d3)", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 8px 32px rgba(124,58,237,0.25)" }}>
                    {me.photoUrl
                      ? <img src={me.photoUrl} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                      : <span style={{ fontSize:"32px", fontWeight:800, color:"white", letterSpacing:"-1px" }}>{senderInitials}</span>}
                  </div>
                  <p style={{ fontSize:"12px", color:"#9ca3af", margin:0 }}>{inviteEmail.photoCaption}</p>
                </div>

                <div style={{ display:"inline-block", background:"#1a1a1a", color:"#fff", fontSize:"14px", fontWeight:700, padding:"12px 22px", borderRadius:"8px", marginBottom:"18px" }}>
                  {inviteEmail.cta}
                </div>
                <p style={{ fontSize:"12px", color:"#78716c", margin:"0 0 8px", lineHeight:1.55, textAlign:"left" }}>
                  <strong>{inviteEmail.privacyLead}</strong> {inviteEmail.privacyRest}
                </p>
                <p style={{ fontSize:"12px", color:"#a8a29e", margin:0, lineHeight:1.5 }}>
                  {inviteEmail.ignore}
                </p>
                <p style={{ fontSize:"11px", color:"#c4c4c4", margin:"14px 0 0" }}>{inviteEmail.footer}</p>
              </div>

              {/* Send bar */}
              <div style={{ background:"#faf5ff", borderTop:"1px solid #ede9fe", padding:"16px 20px", display:"flex", flexDirection:"column", gap:"8px" }}>
                {emailError && (
                  <p style={{ fontSize:"13px", color:"#dc2626", textAlign:"center", margin:0, fontWeight:600 }}>{emailError}</p>
                )}
                <button
                  type="button"
                  onClick={handleReviewClick}
                  style={{
                    width:"100%", display:"flex", alignItems:"center", justifyContent:"center", gap:"8px",
                    height:"50px", border:"none", borderRadius:"12px", cursor:"pointer",
                    background: canSend ? "linear-gradient(135deg,#7c3aed,#c026d3)" : "#e5e7eb",
                    color: canSend ? "white" : "#9ca3af",
                    fontSize:"15px", fontWeight:700,
                    boxShadow: canSend ? "0 8px 24px rgba(124,58,237,0.3)" : "none",
                    transition:"all 0.2s",
                  }}
                >
                  <Send style={{ width:17, height:17 }} />
                  {sending ? "Checking…" : "Review & Send Invite →"}
                </button>
              </div>
                </div>
              )}
              </div>
              ) : null}
            </div>
        </div>

        {/* Sent invites */}
        <div>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"12px" }}>
            <div>
              <h2 style={{ fontSize:"18px", fontWeight:700, color:"#1c1917", margin:0 }}>Sent Invites</h2>
              <p style={{ fontSize:"13px", color:"#78716c", marginTop:"3px" }}>{pendingCount} pending · {joinedCount} joined</p>
            </div>
            <button onClick={loadInvites} disabled={loadingInvites} style={{ display:"flex", alignItems:"center", gap:"6px", padding:"8px 14px", border:"1px solid #e7e5e4", borderRadius:"10px", background:"white", cursor:"pointer", fontSize:"13px", fontWeight:600, color:"#78716c" }}>
              <RefreshCw style={{ width:13, height:13 }} className={loadingInvites ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {loadingInvites ? (
            <div style={{ display:"flex", flexDirection:"column", gap:"8px" }}>
              {[1,2,3].map((i) => <div key={i} style={{ height:64, borderRadius:"14px", background:"#f5f4f0" }} />)}
            </div>
          ) : visibleInvites.length === 0 ? (
            <div style={{ textAlign:"center", padding:"48px 0", color:"#a8a29e" }}>
              <Mail style={{ width:36, height:36, margin:"0 auto 12px", color:"#d6d3d1" }} />
              <p style={{ fontSize:"15px", margin:0 }}>No invites sent yet</p>
            </div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:"8px" }}>
              {visibleInvites.map((invite) => {
                const displayStatus = getInviteDisplayStatus(invite);
                const cfg = STATUS_CONFIG[displayStatus] ?? STATUS_CONFIG.PENDING;
                const Icon = cfg.icon;
                const sentAt    = new Date(invite.createdAt).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" });
                const expiresAt = new Date(invite.expiresAt).toLocaleDateString("en-US", { month:"short", day:"numeric" });
                const isActioning = actioning === invite.id;
                const isPending = invite.status === "PENDING";
                const isInProcess = displayStatus === "IN_PROCESS";
                const isRegistered = displayStatus === "REGISTERED";
                return (
                  <div key={invite.id} style={{ display:"flex", alignItems:"center", gap:"12px", padding:"14px 20px", background:"white", borderRadius:"14px", border:"1px solid #e7e5e4", boxShadow:"0 1px 4px rgba(0,0,0,0.04)", opacity: isActioning ? 0.6 : 1, transition:"opacity 0.2s" }}>
                    {/* Info */}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:"8px", marginBottom:"2px" }}>
                        <p style={{ fontSize:"15px", fontWeight:600, color:"#1c1917", margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{invite.recipientEmail}</p>
                        {invite.relationship && (() => {
                          const rel = RELATIONSHIPS.find((r) => r.value === invite.relationship);
                          return rel ? (
                            <span style={{ fontSize:"11px", fontWeight:700, padding:"1px 8px", borderRadius:"999px", background:`${rel.color}12`, color:rel.color, border:`1px solid ${rel.color}33`, flexShrink:0 }}>
                              {rel.label}
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <p style={{ fontSize:"13px", color:"#a8a29e", margin:"3px 0 0" }}>
                        Sent {sentAt}
                        {isPending && ` · expires ${expiresAt}`}
                        {isInProcess && invite.acceptedAt && invite.inProcessExpiresAt && ` · Verified ${new Date(invite.acceptedAt).toLocaleDateString("en-US", { month:"short", day:"numeric" })} · link good until ${new Date(invite.inProcessExpiresAt).toLocaleDateString("en-US", { month:"short", day:"numeric" })}`}
                        {isRegistered && invite.acceptedAt && ` · joined ${new Date(invite.acceptedAt).toLocaleDateString("en-US", { month:"short", day:"numeric" })}`}
                        {invite.attempts > 0 && ` · ${invite.attempts} attempt${invite.attempts !== 1 ? "s" : ""}`}
                      </p>
                    </div>

                    {/* Status badge */}
                    <span style={{ display:"flex", alignItems:"center", gap:"6px", flexShrink:0 }}>
                      <span style={{ display:"flex", alignItems:"center", gap:"5px", fontSize:"12px", fontWeight:700, padding:"5px 11px", borderRadius:"999px", background:cfg.bg, color:cfg.color, border:`1px solid ${cfg.border}` }}>
                        <Icon style={{ width:12, height:12 }} />
                        {cfg.label}
                      </span>
                      {(invite.sendCount ?? 1) >= 2 && (
                        <span
                          title={resentTooltip(invite)}
                          aria-label={resentTooltip(invite)}
                          style={{
                            display:"inline-flex", alignItems:"center", justifyContent:"center",
                            minWidth:18, height:18, padding:"0 5px", borderRadius:999,
                            background:"#f5f3ff", color:"#6d28d9", border:"1px solid #ddd6fe",
                            fontSize:11, fontWeight:700, lineHeight:1,
                          }}
                        >
                          {invite.sendCount}
                        </span>
                      )}
                    </span>

                    {/* Locked indicator and reset request button */}
                    {(invite.status === "EXPIRED" && invite.attempts >= (invite.maxAttempts || 3)) && (() => {
                      const hasPendingRequest = invite.resetRequests?.some(r => r.status === "PENDING");
                      const hasApprovedRequest = invite.resetRequests?.some(r => r.status === "APPROVED");
                      return (
                        <div style={{ display:"flex", alignItems:"center", gap:"6px", flexShrink:0 }}>
                          <span style={{ display:"flex", alignItems:"center", gap:"4px", fontSize:"11px", fontWeight:700, padding:"4px 10px", borderRadius:"999px", background:"#fef2f2", color:"#dc2626", border:"1px solid #fecaca" }}>
                            <AlertCircle style={{ width:12, height:12 }} />
                            Locked: name didn't match
                          </span>
                          {hasPendingRequest ? (
                            <span style={{ fontSize:"11px", fontWeight:600, color:"#f59e0b", padding:"4px 10px", borderRadius:"8px", background:"#fef9c3", border:"1px solid #fde68a" }}>
                              Reset pending
                            </span>
                          ) : hasApprovedRequest ? (
                            <span style={{ fontSize:"11px", fontWeight:600, color:"#16a34a", padding:"4px 10px", borderRadius:"8px", background:"#dcfce7", border:"1px solid #bbf7d0" }}>
                              Reset approved
                            </span>
                          ) : canRequestReset ? (
                            <button
                              onClick={() => handleRequestReset(invite.id)}
                              disabled={requestingReset === invite.id}
                              style={{ display:"flex", alignItems:"center", gap:"4px", padding:"4px 10px", border:"1px solid #d8b4fe", borderRadius:"8px", background:"#faf5ff", color:"#7c3aed", fontSize:"11px", fontWeight:700, cursor:"pointer", opacity: requestingReset === invite.id ? 0.6 : 1 }}
                            >
                              <RefreshCw style={{ width:12, height:12 }} />
                              {requestingReset === invite.id ? "Requesting…" : "Request reset"}
                            </button>
                          ) : (
                            <span style={{ fontSize:"10px", color:"#78716c" }} title={nextResetAvailable ? `Available after ${new Date(nextResetAvailable).toLocaleDateString()}` : ""}>
                              1 reset / 30 days
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {isRegistered && invite.recipientAccount && (
                      <span
                        title="Their AMIH account (site-wide)"
                        style={{
                          display:"flex", alignItems:"center", gap:"4px",
                          fontSize:"11px", fontWeight:700, padding:"4px 9px", borderRadius:"999px",
                          background:
                            invite.recipientAccount.status === "active" ? "#dcfce7"
                            : invite.recipientAccount.status === "suspended" ? "#fef9c3"
                            : "#e2e8f0",
                          color:
                            invite.recipientAccount.status === "active" ? "#166534"
                            : invite.recipientAccount.status === "suspended" ? "#854d0e"
                            : "#475569",
                          border:"1px solid rgba(0,0,0,0.06)",
                          flexShrink:0,
                          textTransform:"capitalize",
                        }}
                      >
                        Account · {invite.recipientAccount.status}
                      </span>
                    )}

                    {isAdmin && isRegistered && (
                      <Link
                        href="/admin"
                        style={{
                          fontSize:"11px", fontWeight:700, color:"#1d4ed8", textDecoration:"none",
                          padding:"4px 8px", borderRadius:"8px", background:"#eff6ff", flexShrink:0,
                        }}
                      >
                        Admin actions →
                      </Link>
                    )}

                    {/* Actions */}
                    <div style={{ display:"flex", gap:"6px", flexShrink:0 }}>
                      {(displayStatus === "PENDING" || displayStatus === "CANCELLED" || displayStatus === "EXPIRED") && (
                        inviteResendWaitMs(invite) > 0 ? (
                          <button
                            type="button"
                            disabled
                            title={resentWaitTooltip(invite)}
                            aria-label={resentWaitTooltip(invite)}
                            style={{ display:"flex", alignItems:"center", gap:"5px", padding:"5px 10px", border:"1px solid #e7e5e4", borderRadius:"8px", background:"#f5f5f4", color:"#a8a29e", fontSize:"12px", fontWeight:700, cursor:"not-allowed" }}
                          >
                            Sent ✓
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleResend(invite)}
                            style={{ display:"flex", alignItems:"center", gap:"5px", padding:"5px 10px", border:"1px solid #ddd6fe", borderRadius:"8px", background:"#f5f3ff", color:"#6d28d9", fontSize:"12px", fontWeight:700, cursor:"pointer" }}
                          >
                            <Send style={{ width:13, height:13 }} />
                            Resend
                          </button>
                        )
                      )}
                      {/* Cancel — pending or in-process (not registered) */}
                      {(isPending || isInProcess) && (
                        <button
                          onClick={() => handleCancel(invite.id)}
                          disabled={isActioning}
                          style={{ display:"flex", alignItems:"center", gap:"5px", padding:"5px 10px", border:"1px solid #fecaca", borderRadius:"8px", background:"#fef2f2", color:"#dc2626", fontSize:"12px", fontWeight:700, cursor:"pointer" }}
                        >
                          <Ban style={{ width:13, height:13 }} />
                          {isActioning ? "…" : "Cancel"}
                        </button>
                      )}

                      {/* Delete — not on registered invites */}
                      {!isRegistered && (
                        confirmDelete === invite.id ? (
                          <div style={{ display:"flex", gap:"4px" }}>
                            <button
                              onClick={() => handleDelete(invite.id)}
                              disabled={isActioning}
                              style={{ padding:"5px 10px", border:"1px solid #dc2626", borderRadius:"8px", background:"#dc2626", color:"white", fontSize:"12px", fontWeight:700, cursor:"pointer" }}
                            >
                              {isActioning ? "…" : "Confirm"}
                            </button>
                            <button
                              onClick={() => setConfirmDelete(null)}
                              style={{ padding:"5px 8px", border:"1px solid #e7e5e4", borderRadius:"8px", background:"white", color:"#78716c", fontSize:"12px", cursor:"pointer" }}
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDelete(invite.id)}
                            disabled={isActioning}
                            style={{ display:"flex", alignItems:"center", gap:"5px", padding:"5px 10px", border:"1px solid #fecaca", borderRadius:"8px", background:"#fef2f2", color:"#dc2626", fontSize:"12px", fontWeight:700, cursor:"pointer" }}
                          >
                            <Trash2 style={{ width:13, height:13 }} />
                            {isActioning ? "…" : "Delete"}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

