"use client";

import { Plus, Shield, CheckCircle } from "lucide-react";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";
import { DOXED_THRESHOLD, getVerificationLevel, getDoxedProgress } from "@/lib/trust/config";

type TrustUnitMember = {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
};

type TrustUnit = {
  id: string;
  members: Array<{ user: TrustUnitMember }>;
};

interface TrustUnitVisualizationProps {
  trustUnits: TrustUnit[];
  currentUserId: string;
  onInviteClick?: () => void;
  /** Slim one-liner for the dashboard right rail. */
  rail?: boolean;
  /** True when this member has already sent invites or other people are on the network. */
  hasNetworkActivity?: boolean;
}

function MemberAvatar({ member, size = 32 }: { member: TrustUnitMember; size?: number }) {
  const initials = `${member.firstName[0] || ""}${member.lastName[0] || ""}`.toUpperCase();
  
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radii.full,
        overflow: "hidden",
        background: member.photoUrl ? "transparent" : gradients.brand,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: `2px solid ${colors.surface.card}`,
        boxShadow: shadows.sm,
        flexShrink: 0,
      }}
    >
      {member.photoUrl ? (
        <img
          src={member.photoUrl}
          alt={`${member.firstName} ${member.lastName}`}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span style={{ color: colors.text.inverse, fontSize: size * 0.4, fontWeight: typography.fontWeight.bold }}>
          {initials}
        </span>
      )}
    </div>
  );
}

function TriadCard({ unit, currentUserId }: { unit: TrustUnit; currentUserId: string }) {
  const members = unit.members.map(m => m.user);
  const otherMembers = members.filter(m => m.id !== currentUserId);
  
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "8px",
        padding: "12px",
        background: colors.brand.violet[50],
        borderRadius: radii.lg,
        border: `1px solid ${colors.brand.violet[200]}`,
        minWidth: "90px",
      }}
    >
      {/* Triangle arrangement of avatars */}
      <div style={{ position: "relative", width: "60px", height: "52px" }}>
        {/* Top avatar (current user or first member) */}
        <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)" }}>
          <MemberAvatar member={members.find(m => m.id === currentUserId) || members[0]} size={24} />
        </div>
        {/* Bottom left */}
        <div style={{ position: "absolute", bottom: 0, left: 0 }}>
          <MemberAvatar member={otherMembers[0] || members[1]} size={24} />
        </div>
        {/* Bottom right */}
        <div style={{ position: "absolute", bottom: 0, right: 0 }}>
          <MemberAvatar member={otherMembers[1] || members[2]} size={24} />
        </div>
        {/* Connecting lines (triangle edges) */}
        <svg
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          viewBox="0 0 60 52"
        >
          <path
            d="M30 8 L8 44 L52 44 Z"
            fill="none"
            stroke={colors.brand.violet[300]}
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
        </svg>
      </div>
      {/* Label */}
      <div style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary, textAlign: "center", lineHeight: 1.2 }}>
        {otherMembers.slice(0, 2).map(m => m.firstName).join(" · ")}
      </div>
    </div>
  );
}

function EmptyTriadSlot({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "6px",
        padding: "12px",
        background: colors.surface.muted,
        borderRadius: radii.lg,
        border: `2px dashed ${colors.border.default}`,
        minWidth: "90px",
        minHeight: "90px",
        cursor: "pointer",
        transition: `all ${transitions.fast}`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = colors.brand.violet[400];
        e.currentTarget.style.background = colors.brand.violet[50];
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = colors.border.default;
        e.currentTarget.style.background = colors.surface.muted;
      }}
    >
      <Plus style={{ width: 20, height: 20, color: colors.text.muted }} />
      <span style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, fontWeight: typography.fontWeight.medium }}>
        Invite
      </span>
    </button>
  );
}

export function TrustUnitVisualization({
  trustUnits,
  currentUserId,
  onInviteClick,
  rail = false,
  hasNetworkActivity = false,
}: TrustUnitVisualizationProps) {
  const trustUnitCount = trustUnits.length;
  const verificationLevel = getVerificationLevel(trustUnitCount);
  const progress = getDoxedProgress(trustUnitCount);
  const isDoxed = verificationLevel === "doxed";
  const emptySlots = Math.min(Math.max(0, DOXED_THRESHOLD - trustUnitCount), 3);

  if (rail) {
    const names = trustUnits
      .flatMap((unit) => unit.members.map((m) => m.user))
      .filter((member) => member.id !== currentUserId)
      .map((member) => member.firstName)
      .filter((name, index, all) => all.indexOf(name) === index)
      .slice(0, 2);
    const detail =
      trustUnitCount === 0
        ? "No trust units yet"
        : names.length > 0
          ? `${trustUnitCount} · ${names.join(", ")}`
          : `${trustUnitCount} unit${trustUnitCount === 1 ? "" : "s"}`;
    const inviteLabel =
      trustUnitCount === 0 && !hasNetworkActivity ? "Send your first invite" : "Invite";

    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "7px 10px",
          background: colors.surface.card,
          borderRadius: radii.lg,
          border: `1px solid ${colors.border.default}`,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.bold,
              color: colors.text.primary,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
            }}
          >
            Your Trust Units
          </div>
          <div
            style={{
              marginTop: 1,
              fontSize: 11,
              color: colors.text.tertiary,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {detail}
          </div>
        </div>
        <button
          type="button"
          onClick={onInviteClick}
          style={{
            flexShrink: 0,
            border: "none",
            background: "transparent",
            padding: 0,
            fontSize: 11,
            fontWeight: typography.fontWeight.bold,
            color: colors.brand.violet[700],
            cursor: "pointer",
          }}
        >
          {inviteLabel}
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        background: colors.surface.card,
        borderRadius: radii["2xl"],
        border: `1px solid ${colors.border.default}`,
        padding: "20px",
        boxShadow: shadows.card,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: radii.lg,
              background: isDoxed ? `linear-gradient(135deg, ${colors.semantic.success.main}, ${colors.semantic.success.dark})` : gradients.brand,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isDoxed ? (
              <CheckCircle style={{ width: 20, height: 20, color: colors.text.inverse }} />
            ) : (
              <Shield style={{ width: 20, height: 20, color: colors.text.inverse }} />
            )}
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
              Your Trust Units
            </h3>
            <p style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
              Triads of three who vouch for each other
            </p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", justifyContent: "flex-end" }}>
        {trustUnitCount === 0 && (
          <button
            type="button"
            onClick={onInviteClick}
            style={{
              padding: "8px 14px",
              background: gradients.brand,
              border: "none",
              borderRadius: radii.lg,
              color: colors.text.inverse,
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.bold,
              cursor: "pointer",
              boxShadow: shadows.brand,
              whiteSpace: "nowrap",
            }}
          >
            {hasNetworkActivity ? "Invite" : "Send your first invite →"}
          </button>
        )}
        <div
          style={{
            padding: "4px 10px",
            borderRadius: radii.full,
            background: isDoxed ? colors.semantic.success.light : colors.brand.violet[50],
            border: `1px solid ${isDoxed ? colors.semantic.success.main : colors.brand.violet[200]}`,
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.bold,
            color: isDoxed ? colors.semantic.success.dark : colors.brand.violet[700],
          }}
        >
          {trustUnitCount} / {DOXED_THRESHOLD}
        </div>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: "16px" }}>
        <div
          style={{
            height: "8px",
            background: colors.neutral[100],
            borderRadius: radii.full,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${progress}%`,
              background: isDoxed ? colors.semantic.success.main : gradients.brand,
              borderRadius: radii.full,
              transition: `width ${transitions.slow}`,
            }}
          />
        </div>
        <p style={{ margin: "6px 0 0", fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          {isDoxed
            ? "✓ Fully verified — Doxed status achieved"
            : `${DOXED_THRESHOLD - trustUnitCount} more trust unit${DOXED_THRESHOLD - trustUnitCount !== 1 ? "s" : ""} to reach Doxed status`}
        </p>
      </div>

      {/* Trust units grid, or one short line when there are none yet (the invite button sits in the header) */}
      {trustUnitCount === 0 ? (
        <p style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary, lineHeight: 1.5 }}>
          <strong style={{ color: colors.text.primary }}>Start building your trust units.</strong>{" "}
          Invite people you know in real life. When three of you vouch for each other, you form a trust unit — a triad.
        </p>
      ) : (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        {trustUnits.slice(0, 6).map((unit) => (
          <TriadCard key={unit.id} unit={unit} currentUserId={currentUserId} />
        ))}
        {trustUnits.length > 6 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "12px",
              background: colors.neutral[50],
              borderRadius: radii.lg,
              minWidth: "90px",
              fontSize: typography.fontSize.sm,
              color: colors.text.tertiary,
              fontWeight: typography.fontWeight.medium,
            }}
          >
            +{trustUnits.length - 6} more
          </div>
        )}
        {emptySlots > 0 && Array.from({ length: emptySlots }).map((_, i) => (
          <EmptyTriadSlot key={`empty-${i}`} onClick={onInviteClick} />
        ))}
      </div>
      )}

      {/* Invite CTA if not doxed and has some trust units */}
      {!isDoxed && trustUnitCount > 0 && (
        <button
          type="button"
          onClick={onInviteClick}
          style={{
            marginTop: "16px",
            width: "100%",
            padding: "12px",
            background: gradients.brand,
            border: "none",
            borderRadius: radii.lg,
            color: colors.text.inverse,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.bold,
            cursor: "pointer",
            boxShadow: shadows.brand,
            transition: `transform ${transitions.fast}`,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}
        >
          Invite to build trust units →
        </button>
      )}
    </div>
  );
}
