"use client";

import { useState, useEffect, useCallback } from "react";
import { Download, Trash2, RefreshCw, ExternalLink, AlertTriangle, CheckCircle, Users, Triangle, Mail } from "lucide-react";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";

interface DemoScenario {
  id: string;
  label: string;
  description: string;
  type: string;
  ledgerUrl?: string;
}

interface DemoStats {
  memberCount: number;
  triadCount: number;
  inviteCount: number;
  anchorHandle: string | null;
  anchorTrustUnits: number;
  defaultAnchorHandle: string;
  anchorExists: boolean;
  anchorName: string | null;
  scenarios: DemoScenario[];
}

const card: React.CSSProperties = {
  background: colors.surface.card,
  borderRadius: radii["2xl"],
  border: `1px solid ${colors.border.default}`,
  overflow: "hidden",
  boxShadow: shadows.card,
};

const button = (variant: "primary" | "danger" | "secondary"): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px 20px",
  borderRadius: radii.lg,
  fontSize: typography.fontSize.sm,
  fontWeight: typography.fontWeight.bold,
  border: "none",
  cursor: "pointer",
  transition: `all ${transitions.fast}`,
  ...(variant === "primary" && {
    background: gradients.brand,
    color: colors.text.inverse,
    boxShadow: shadows.brand,
  }),
  ...(variant === "danger" && {
    background: colors.semantic.error.main,
    color: colors.text.inverse,
  }),
  ...(variant === "secondary" && {
    background: colors.surface.muted,
    color: colors.text.secondary,
    border: `1px solid ${colors.border.default}`,
  }),
});

const statCard: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  padding: "16px",
  background: colors.surface.muted,
  borderRadius: radii.lg,
  flex: "1 1 150px",
};

export function DemoNetworkControls() {
  const [stats, setStats] = useState<DemoStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<"load" | "clear" | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error" | "warning"; text: string } | null>(null);
  const [anchorHandle, setAnchorHandle] = useState("");

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/demo/stats");
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error("Failed to fetch demo stats:", e);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handleLoad = async () => {
    const targetHandle = anchorHandle.trim() || stats?.defaultAnchorHandle || "blk911";
    
    setLoading(true);
    setAction("load");
    setMessage(null);

    try {
      const res = await fetch("/api/admin/demo/load", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anchorHandle: targetHandle }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setMessage({
          type: "success",
          text: `Loaded under ${data.anchorHandle}: ${data.membersCreated} members, ${data.triadsCreated} triads (${data.anchorTrustUnits} for anchor)`,
        });
        await fetchStats();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to load demo network" });
      }
    } catch (e) {
      setMessage({ type: "error", text: "Network error" });
    } finally {
      setLoading(false);
      setAction(null);
    }
  };

  const handleClear = async () => {
    if (!confirm("Are you sure you want to clear all demo data? This only removes demo records (isDemo: true), not real users.")) {
      return;
    }

    setLoading(true);
    setAction("clear");
    setMessage(null);

    try {
      const res = await fetch("/api/admin/demo/clear", { method: "DELETE" });
      const data = await res.json();

      if (res.ok && data.success) {
        setMessage({
          type: "success",
          text: `Cleared ${data.membersDeleted} members, ${data.triadsDeleted} triads, ${data.invitesDeleted} invites`,
        });
        await fetchStats();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to clear demo data" });
      }
    } catch (e) {
      setMessage({ type: "error", text: "Network error" });
    } finally {
      setLoading(false);
      setAction(null);
    }
  };

  const hasData = stats && (stats.memberCount > 0 || stats.inviteCount > 0);

  return (
    <div style={card}>
      {/* Header */}
      <div
        style={{
          padding: "20px 24px",
          borderBottom: `1px solid ${colors.border.default}`,
          background: `linear-gradient(135deg, ${colors.brand.violet[50]}, ${colors.brand.fuchsia[50]})`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
                color: colors.text.primary,
              }}
            >
              Demo Network
            </h3>
            <p style={{ margin: "4px 0 0", fontSize: typography.fontSize.sm, color: colors.text.tertiary }}>
              Seed test data for the trust unit visualization and ledger
            </p>
          </div>
          <button
            type="button"
            onClick={fetchStats}
            disabled={loading}
            style={{
              ...button("secondary"),
              padding: "8px",
              opacity: loading ? 0.6 : 1,
            }}
            title="Refresh stats"
          >
            <RefreshCw style={{ width: 16, height: 16, animation: loading ? "spin 1s linear infinite" : "none" }} />
          </button>
        </div>
      </div>

      {/* Stats */}
      <div style={{ padding: "20px 24px" }}>
        {stats && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
            <div style={statCard}>
              <Users style={{ width: 20, height: 20, color: colors.brand.violet[600] }} />
              <div>
                <div style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
                  {stats.memberCount}
                </div>
                <div style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>Demo Members</div>
              </div>
            </div>
            <div style={statCard}>
              <Triangle style={{ width: 20, height: 20, color: colors.brand.fuchsia[600] }} />
              <div>
                <div style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
                  {stats.triadCount}
                </div>
                <div style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>Trust Units</div>
              </div>
            </div>
            <div style={statCard}>
              <Mail style={{ width: 20, height: 20, color: colors.neutral[600] }} />
              <div>
                <div style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
                  {stats.inviteCount}
                </div>
                <div style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>Demo Invites</div>
              </div>
            </div>
          </div>
        )}

        {/* Anchor status */}
        {stats && (
          <div
            style={{
              marginBottom: "16px",
              padding: "12px 16px",
              borderRadius: radii.lg,
              background: stats.anchorExists ? colors.semantic.success.light : colors.semantic.warning.light,
              border: `1px solid ${stats.anchorExists ? colors.semantic.success.main : colors.semantic.warning.main}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {stats.anchorExists ? (
                <CheckCircle style={{ width: 16, height: 16, color: colors.semantic.success.main }} />
              ) : (
                <AlertTriangle style={{ width: 16, height: 16, color: colors.semantic.warning.main }} />
              )}
              <span style={{ fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.medium }}>
                {stats.anchorExists ? (
                  <>
                    Anchor: <strong>{stats.anchorName}</strong> ({stats.defaultAnchorHandle})
                    {stats.anchorTrustUnits > 0 && ` · ${stats.anchorTrustUnits} trust units`}
                  </>
                ) : (
                  <>
                    <strong>{stats.defaultAnchorHandle}</strong> not found — invite and register this member first
                  </>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Anchor handle input */}
        <div style={{ marginBottom: "16px" }}>
          <label
            htmlFor="anchor-handle"
            style={{
              display: "block",
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.medium,
              color: colors.text.secondary,
              marginBottom: "6px",
            }}
          >
            Anchor handle (default: {stats?.defaultAnchorHandle || "blk911"})
          </label>
          <input
            id="anchor-handle"
            type="text"
            value={anchorHandle}
            onChange={(e) => setAnchorHandle(e.target.value)}
            placeholder={stats?.defaultAnchorHandle || "blk911"}
            style={{
              width: "100%",
              maxWidth: "200px",
              padding: "8px 12px",
              borderRadius: radii.md,
              border: `1px solid ${colors.border.default}`,
              fontSize: typography.fontSize.sm,
              background: colors.surface.card,
            }}
          />
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={handleLoad}
            disabled={loading || (stats !== null && !stats.anchorExists && !anchorHandle.trim())}
            style={{
              ...button("primary"),
              opacity: loading && action === "load" ? 0.7 : 1,
            }}
          >
            <Download style={{ width: 16, height: 16 }} />
            {loading && action === "load" ? "Loading..." : "Load Demo Network"}
          </button>
          {hasData && (
            <button
              type="button"
              onClick={handleClear}
              disabled={loading}
              style={{
                ...button("danger"),
                opacity: loading && action === "clear" ? 0.7 : 1,
              }}
            >
              <Trash2 style={{ width: 16, height: 16 }} />
              {loading && action === "clear" ? "Clearing..." : "Clear Demo Data"}
            </button>
          )}
        </div>

        {/* Message */}
        {message && (
          <div
            style={{
              marginTop: "16px",
              padding: "12px 16px",
              borderRadius: radii.lg,
              display: "flex",
              alignItems: "center",
              gap: "10px",
              background: message.type === "success" ? colors.semantic.success.light : colors.semantic.error.light,
              border: `1px solid ${message.type === "success" ? colors.semantic.success.main : colors.semantic.error.main}`,
            }}
          >
            {message.type === "success" ? (
              <CheckCircle style={{ width: 18, height: 18, color: colors.semantic.success.main, flexShrink: 0 }} />
            ) : (
              <AlertTriangle style={{ width: 18, height: 18, color: colors.semantic.error.main, flexShrink: 0 }} />
            )}
            <span
              style={{
                fontSize: typography.fontSize.sm,
                color: message.type === "success" ? colors.semantic.success.dark : colors.semantic.error.dark,
              }}
            >
              {message.text}
            </span>
          </div>
        )}
      </div>

      {/* Scenarios */}
      {stats && stats.scenarios.length > 0 && hasData && (
        <div style={{ padding: "0 24px 24px" }}>
          <h4
            style={{
              margin: "0 0 12px",
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.bold,
              color: colors.text.secondary,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Demo Scenarios
          </h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {stats.scenarios.map((scenario) => (
              <div
                key={scenario.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "12px 16px",
                  background: colors.surface.muted,
                  borderRadius: radii.lg,
                  border: `1px solid ${colors.border.default}`,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "4px",
                    }}
                  >
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: radii.full,
                        fontSize: typography.fontSize.xs,
                        fontWeight: typography.fontWeight.bold,
                        background: getScenarioColor(scenario.type).bg,
                        color: getScenarioColor(scenario.type).text,
                      }}
                    >
                      {scenario.type.replace(/_/g, " ")}
                    </span>
                    <span style={{ fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold, color: colors.text.primary }}>
                      {scenario.label}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.muted, lineHeight: 1.4 }}>
                    {scenario.description}
                  </p>
                </div>
                {scenario.ledgerUrl && (
                  <a
                    href={scenario.ledgerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "6px 10px",
                      borderRadius: radii.md,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.medium,
                      color: colors.brand.violet[700],
                      background: colors.brand.violet[50],
                      textDecoration: "none",
                      flexShrink: 0,
                    }}
                  >
                    View <ExternalLink style={{ width: 12, height: 12 }} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Info note */}
      <div
        style={{
          padding: "16px 24px",
          borderTop: `1px solid ${colors.border.default}`,
          background: colors.neutral[50],
        }}
      >
        <p style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.muted, lineHeight: 1.5 }}>
          <strong>Safe for production:</strong> All demo records are flagged with{" "}
          <code style={{ background: colors.neutral[100], padding: "1px 4px", borderRadius: "3px" }}>isDemo: true</code>.
          Clear only removes demo data — real users, invites, and trust units are never touched.
        </p>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

function getScenarioColor(type: string): { bg: string; text: string } {
  switch (type) {
    case "failed_challenge":
      return { bg: colors.semantic.error.light, text: colors.semantic.error.dark };
    case "incomplete_triad":
      return { bg: colors.semantic.warning.light, text: colors.semantic.warning.dark };
    case "pending_invite":
      return { bg: colors.brand.violet[50], text: colors.brand.violet[700] };
    case "expired_invite":
      return { bg: colors.neutral[100], text: colors.neutral[600] };
    case "low_diversity":
      return { bg: colors.semantic.warning.light, text: colors.semantic.warning.dark };
    case "revoked_vouch":
      return { bg: colors.semantic.error.light, text: colors.semantic.error.dark };
    default:
      return { bg: colors.neutral[100], text: colors.neutral[600] };
  }
}
