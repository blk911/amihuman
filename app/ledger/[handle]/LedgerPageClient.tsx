"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Shield,
  CheckCircle,
  ChevronRight,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  User,
  Calendar,
} from "lucide-react";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";
import { DOXED_THRESHOLD } from "@/lib/trust/config";
import type { LedgerProfile, LedgerLineageNode, LedgerTrustUnit, LedgerInvitee, LedgerVisibility } from "@/lib/ledger/types";

function LedgerSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ handle: string; displayName: string | null; isDoxed: boolean }>>([]);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (q.length < 2) {
      setResults([]);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/ledger/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setResults(data.results || []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "relative", maxWidth: "400px", width: "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "10px 14px",
          background: colors.surface.card,
          borderRadius: radii.lg,
          border: `1.5px solid ${focused ? colors.brand.violet[400] : colors.border.default}`,
          boxShadow: focused ? `0 0 0 3px ${colors.brand.violet[100]}` : shadows.sm,
          transition: `all ${transitions.fast}`,
        }}
      >
        <Search style={{ width: 18, height: 18, color: colors.text.muted }} />
        <input
          type="text"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          placeholder="Search by name..."
          style={{
            flex: 1,
            border: "none",
            outline: "none",
            fontSize: typography.fontSize.sm,
            color: colors.text.primary,
            background: "transparent",
          }}
        />
        {loading && (
          <div
            style={{
              width: 16,
              height: 16,
              border: `2px solid ${colors.neutral[200]}`,
              borderTopColor: colors.brand.violet[600],
              borderRadius: radii.full,
              animation: "spin 0.6s linear infinite",
            }}
          />
        )}
      </div>

      {/* Results dropdown */}
      {focused && results.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            background: colors.surface.card,
            borderRadius: radii.lg,
            border: `1px solid ${colors.border.default}`,
            boxShadow: shadows.lg,
            zIndex: 50,
            maxHeight: "240px",
            overflowY: "auto",
          }}
        >
          {results.map((r) => (
            <button
              key={r.handle}
              type="button"
              onClick={() => router.push(`/ledger/${r.handle}`)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "10px 14px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                textAlign: "left",
                transition: `background ${transitions.fast}`,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = colors.neutral[50]; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              {r.isDoxed ? (
                <CheckCircle style={{ width: 16, height: 16, color: colors.semantic.success.main }} />
              ) : (
                <Shield style={{ width: 16, height: 16, color: colors.brand.violet[600] }} />
              )}
              <span style={{ fontSize: typography.fontSize.sm, color: colors.text.primary }}>
                {r.displayName || r.handle}
              </span>
            </button>
          ))}
        </div>
      )}

      <style jsx>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

function MemberCard({
  handle,
  displayName,
  photoUrl,
  visibility,
  isDoxed,
  isFounder,
  subtitle,
  onClick,
}: {
  handle: string | null;
  displayName: string | null;
  photoUrl: string | null;
  visibility: LedgerVisibility;
  isDoxed?: boolean;
  isFounder?: boolean;
  subtitle?: string;
  onClick?: () => void;
}) {
  const isPublic = visibility === "public" && handle;
  const name = displayName || "Verified member";
  const initials = displayName
    ? displayName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "VM";

  const content = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "10px 12px",
        background: colors.surface.card,
        borderRadius: radii.lg,
        border: `1px solid ${colors.border.default}`,
        cursor: isPublic ? "pointer" : "default",
        transition: `all ${transitions.fast}`,
      }}
      onMouseEnter={(e) => {
        if (isPublic) {
          e.currentTarget.style.borderColor = colors.brand.violet[300];
          e.currentTarget.style.boxShadow = shadows.md;
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = colors.border.default;
        e.currentTarget.style.boxShadow = "none";
      }}
      onClick={onClick}
    >
      {/* Avatar */}
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: radii.full,
          overflow: "hidden",
          background: photoUrl ? "transparent" : colors.neutral[200],
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {photoUrl ? (
          <img src={photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <User style={{ width: 18, height: 18, color: colors.text.muted }} />
        )}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span
            style={{
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.semibold,
              color: isPublic ? colors.text.primary : colors.text.tertiary,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {name}
          </span>
          {isDoxed !== undefined && (
            isDoxed ? (
              <CheckCircle style={{ width: 14, height: 14, color: colors.semantic.success.main, flexShrink: 0 }} />
            ) : (
              <Shield style={{ width: 14, height: 14, color: colors.brand.violet[500], flexShrink: 0 }} />
            )
          )}
          {isFounder && (
            <span
              style={{
                padding: "2px 6px",
                borderRadius: radii.full,
                background: colors.brand.fuchsia[50],
                border: `1px solid ${colors.brand.fuchsia[200]}`,
                fontSize: "10px",
                fontWeight: typography.fontWeight.bold,
                color: colors.brand.fuchsia[700],
                flexShrink: 0,
              }}
            >
              Founder
            </span>
          )}
        </div>
        {subtitle && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>
            {subtitle}
          </span>
        )}
      </div>

      {/* Arrow for clickable */}
      {isPublic && (
        <ChevronRight style={{ width: 16, height: 16, color: colors.text.muted, flexShrink: 0 }} />
      )}
    </div>
  );

  if (isPublic && handle) {
    return <Link href={`/ledger/${handle}`} style={{ textDecoration: "none" }}>{content}</Link>;
  }

  return content;
}

function TriadDisplay({ unit, currentHandle }: { unit: LedgerTrustUnit; currentHandle: string | null }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "12px",
        background: colors.brand.violet[50],
        borderRadius: radii.lg,
        border: `1px solid ${colors.brand.violet[200]}`,
      }}
    >
      {/* Triangle visualization */}
      <div style={{ position: "relative", width: "48px", height: "42px", flexShrink: 0 }}>
        <svg viewBox="0 0 48 42" style={{ width: "100%", height: "100%" }}>
          <path
            d="M24 4 L4 38 L44 38 Z"
            fill="none"
            stroke={colors.brand.violet[300]}
            strokeWidth="2"
            strokeDasharray="4 2"
          />
        </svg>
      </div>

      {/* Members */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", flex: 1 }}>
        {unit.members.map((m, i) => {
          const isPublic = m.visibility === "public" && m.handle;
          const name = m.displayName || "Verified";
          const isCurrent = m.handle === currentHandle;

          return (
            <span key={i}>
              {isPublic && m.handle && !isCurrent ? (
                <Link
                  href={`/ledger/${m.handle}`}
                  style={{
                    fontSize: typography.fontSize.xs,
                    color: colors.brand.violet[700],
                    fontWeight: typography.fontWeight.medium,
                    textDecoration: "none",
                  }}
                >
                  {name}
                </Link>
              ) : (
                <span
                  style={{
                    fontSize: typography.fontSize.xs,
                    color: isCurrent ? colors.text.primary : colors.text.tertiary,
                    fontWeight: isCurrent ? typography.fontWeight.bold : typography.fontWeight.medium,
                  }}
                >
                  {isCurrent ? "You" : name}
                </span>
              )}
              {i < unit.members.length - 1 && (
                <span style={{ color: colors.text.muted, margin: "0 4px" }}>·</span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function LedgerPageClient({ profile }: { profile: LedgerProfile }) {
  const { member, lineage, trustUnits, invitees, networkSize } = profile;
  const router = useRouter();

  const displayName = member.displayName || "Verified Member";
  const verifiedDate = new Date(member.verifiedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div style={{ minHeight: "100vh", background: colors.surface.page }}>
      {/* Header */}
      <header
        style={{
          background: colors.surface.card,
          borderBottom: `1px solid ${colors.border.default}`,
          padding: "16px 24px",
        }}
      >
        <div style={{ maxWidth: "900px", margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px" }}>
            <Link href="/" style={{ display: "flex", alignItems: "center", gap: "10px", textDecoration: "none" }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: radii.lg,
                  overflow: "hidden",
                  border: `1px solid ${colors.border.default}`,
                }}
              >
                <img src="/images/amihuman-logo.png" alt="AMIHUMAN" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
              <div>
                <div style={{ fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.black, color: colors.text.primary }}>
                  The Human Ledger
                </div>
                <div style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>
                  by AMIHUMAN.NET
                </div>
              </div>
            </Link>

            <LedgerSearch />
          </div>
        </div>
      </header>

      {/* Main content */}
      <main style={{ maxWidth: "900px", margin: "0 auto", padding: "32px 24px" }}>
        {/* Member status card */}
        <div
          style={{
            background: colors.surface.card,
            borderRadius: radii["2xl"],
            border: `1px solid ${colors.border.default}`,
            boxShadow: shadows.md,
            padding: "28px",
            marginBottom: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "20px", flexWrap: "wrap" }}>
            {/* Avatar */}
            <div
              style={{
                width: 80,
                height: 80,
                borderRadius: radii.xl,
                overflow: "hidden",
                background: member.photoUrl ? "transparent" : gradients.brand,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `3px solid ${member.isDoxed ? colors.semantic.success.main : colors.brand.violet[400]}`,
                boxShadow: member.isDoxed
                  ? `0 0 0 4px ${colors.semantic.success.light}`
                  : `0 0 0 4px ${colors.brand.violet[100]}`,
                flexShrink: 0,
              }}
            >
              {member.photoUrl ? (
                <img src={member.photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <User style={{ width: 36, height: 36, color: colors.text.inverse }} />
              )}
            </div>

            {/* Info */}
            <div style={{ flex: 1, minWidth: "200px" }}>
              <h1
                style={{
                  margin: "0 0 8px",
                  fontSize: typography.fontSize["2xl"],
                  fontWeight: typography.fontWeight.black,
                  color: colors.text.primary,
                }}
              >
                {displayName}
              </h1>

              {/* Status badge */}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "12px" }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 12px",
                    borderRadius: radii.full,
                    background: member.isDoxed ? colors.semantic.success.light : colors.brand.violet[50],
                    border: `1px solid ${member.isDoxed ? colors.semantic.success.main : colors.brand.violet[300]}`,
                  }}
                >
                  {member.isDoxed ? (
                    <CheckCircle style={{ width: 16, height: 16, color: colors.semantic.success.main }} />
                  ) : (
                    <Shield style={{ width: 16, height: 16, color: colors.brand.violet[600] }} />
                  )}
                  <span
                    style={{
                      fontSize: typography.fontSize.sm,
                      fontWeight: typography.fontWeight.bold,
                      color: member.isDoxed ? colors.semantic.success.dark : colors.brand.violet[700],
                    }}
                  >
                    {member.isDoxed ? "Doxed" : "In Progress"}
                  </span>
                </div>

                <span style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary }}>
                  {member.trustUnitCount} trust unit{member.trustUnitCount !== 1 ? "s" : ""}
                  {!member.isDoxed && ` / ${DOXED_THRESHOLD}`}
                </span>

                {member.isFounder && (
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: radii.full,
                      background: colors.brand.fuchsia[50],
                      border: `1px solid ${colors.brand.fuchsia[200]}`,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                      color: colors.brand.fuchsia[700],
                    }}
                  >
                    ✨ Founder
                  </span>
                )}
              </div>

              {/* Meta info */}
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Calendar style={{ width: 14, height: 14, color: colors.text.muted }} />
                  <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                    Verified {verifiedDate}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Users style={{ width: 14, height: 14, color: colors.text.muted }} />
                  <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                    Network of {networkSize.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Progress bar for non-doxed */}
          {!member.isDoxed && (
            <div style={{ marginTop: "20px" }}>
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
                    width: `${Math.min(100, (member.trustUnitCount / DOXED_THRESHOLD) * 100)}%`,
                    background: gradients.brand,
                    borderRadius: radii.full,
                  }}
                />
              </div>
              <p style={{ margin: "6px 0 0", fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                {DOXED_THRESHOLD - member.trustUnitCount} more trust unit{DOXED_THRESHOLD - member.trustUnitCount !== 1 ? "s" : ""} to reach Doxed status
              </p>
            </div>
          )}
        </div>

        {/* Two-column layout */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          {/* Left column: Lineage (up) */}
          <div
            style={{
              background: colors.surface.card,
              borderRadius: radii.xl,
              border: `1px solid ${colors.border.default}`,
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
              <ArrowUpRight style={{ width: 18, height: 18, color: colors.brand.violet[600] }} />
              <h2 style={{ margin: 0, fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
                Invite Lineage
              </h2>
            </div>

            {lineage.length === 0 ? (
              <p style={{ fontSize: typography.fontSize.sm, color: colors.text.muted, margin: 0 }}>
                This is a founding member — no invite lineage.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {lineage.map((node, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <div
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: radii.full,
                        background: colors.neutral[100],
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: typography.fontSize.xs,
                        fontWeight: typography.fontWeight.bold,
                        color: colors.text.muted,
                        flexShrink: 0,
                      }}
                    >
                      {node.depth}
                    </div>
                    <div style={{ flex: 1 }}>
                      <MemberCard
                        handle={node.handle}
                        displayName={node.displayName}
                        photoUrl={node.photoUrl}
                        visibility={node.visibility}
                        isDoxed={node.isDoxed}
                        isFounder={node.isFounder}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right column: Invitees (down) */}
          <div
            style={{
              background: colors.surface.card,
              borderRadius: radii.xl,
              border: `1px solid ${colors.border.default}`,
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
              <ArrowDownRight style={{ width: 18, height: 18, color: colors.brand.fuchsia[600] }} />
              <h2 style={{ margin: 0, fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
                People Invited
              </h2>
              {invitees.length > 0 && (
                <span
                  style={{
                    padding: "2px 8px",
                    borderRadius: radii.full,
                    background: colors.brand.fuchsia[50],
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.bold,
                    color: colors.brand.fuchsia[700],
                  }}
                >
                  {invitees.length}
                </span>
              )}
            </div>

            {invitees.length === 0 ? (
              <p style={{ fontSize: typography.fontSize.sm, color: colors.text.muted, margin: 0 }}>
                No invites sent yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {invitees.slice(0, 10).map((inv, i) => (
                  <MemberCard
                    key={i}
                    handle={inv.handle}
                    displayName={inv.displayName}
                    photoUrl={inv.photoUrl}
                    visibility={inv.visibility}
                    isDoxed={inv.isDoxed}
                    subtitle={`${inv.trustUnitCount} trust unit${inv.trustUnitCount !== 1 ? "s" : ""}`}
                  />
                ))}
                {invitees.length > 10 && (
                  <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, margin: "4px 0 0" }}>
                    +{invitees.length - 10} more
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Trust units section */}
        <div
          style={{
            marginTop: "24px",
            background: colors.surface.card,
            borderRadius: radii.xl,
            border: `1px solid ${colors.border.default}`,
            padding: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <Shield style={{ width: 18, height: 18, color: colors.brand.violet[600] }} />
            <h2 style={{ margin: 0, fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
              Trust Units (Triads)
            </h2>
            {trustUnits.length > 0 && (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: radii.full,
                  background: colors.brand.violet[50],
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.bold,
                  color: colors.brand.violet[700],
                }}
              >
                {trustUnits.length}
              </span>
            )}
          </div>

          {trustUnits.length === 0 ? (
            <p style={{ fontSize: typography.fontSize.sm, color: colors.text.muted, margin: 0 }}>
              No trust units formed yet.
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "12px" }}>
              {trustUnits.map((unit) => (
                <TriadDisplay key={unit.id} unit={unit} currentHandle={member.handle} />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer style={{ marginTop: "48px", textAlign: "center" }}>
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>
            The Human Ledger is a public, read-only record of verified humans.
          </p>
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "4px" }}>
            No private data is exposed. Members control their visibility.
          </p>
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary, marginTop: "12px" }}>
            © 2026 AMIHUMAN.NET · thehumanledger.net
          </p>
        </footer>
      </main>

      <style jsx global>{`
        @media (max-width: 768px) {
          main > div:nth-child(2) {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
