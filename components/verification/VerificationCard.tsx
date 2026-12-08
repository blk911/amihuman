"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Shield, CheckCircle, Users, ExternalLink, X } from "lucide-react";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";
import { DOXED_THRESHOLD } from "@/lib/trust/config";

interface VerificationData {
  verified: boolean;
  isDoxed: boolean;
  trustUnitCount: number;
  networkSize: number;
  verifiedAt: string;
  displayName: string | null;
}

interface VerificationCardProps {
  /** Handle to verify */
  handle: string;
  /** Whether to show as a popup or inline */
  variant?: "popup" | "inline";
  /** Callback when popup is closed */
  onClose?: () => void;
  /** Pre-fetched data (optional, will fetch if not provided) */
  initialData?: VerificationData;
}

export function VerificationCard({
  handle,
  variant = "inline",
  onClose,
  initialData,
}: VerificationCardProps) {
  const [data, setData] = useState<VerificationData | null>(initialData || null);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) return;

    const fetchData = async () => {
      try {
        const res = await fetch(`/api/verify/${encodeURIComponent(handle)}`);
        const json = await res.json();
        
        if (!res.ok || !json.verified) {
          setError(json.error || "Member not found");
          return;
        }
        
        setData(json);
      } catch {
        setError("Failed to verify");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [handle, initialData]);

  const displayName = data?.displayName || "Verified Human";
  const verifiedDate = data?.verifiedAt
    ? new Date(data.verifiedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
      })
    : null;

  const cardContent = (
    <div
      style={{
        background: colors.surface.card,
        borderRadius: radii["2xl"],
        border: `1px solid ${colors.border.default}`,
        boxShadow: variant === "popup" ? shadows.xl : shadows.card,
        overflow: "hidden",
        width: variant === "popup" ? "320px" : "100%",
      }}
    >
      {/* Header */}
      <div
        style={{
          background: gradients.brand,
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: radii.lg,
              overflow: "hidden",
              background: "rgba(255,255,255,0.2)",
            }}
          >
            <img
              src="/images/amihuman-logo.png"
              alt="AMIHUMAN"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
          <span
            style={{
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.bold,
              color: colors.text.inverse,
            }}
          >
            AMIHUMAN.NET
          </span>
        </div>
        {variant === "popup" && onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.15)",
              border: "none",
              borderRadius: radii.full,
              width: 28,
              height: 28,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: colors.text.inverse,
            }}
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        )}
      </div>

      {/* Content */}
      <div style={{ padding: "20px" }}>
        {loading ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <div
              style={{
                width: 32,
                height: 32,
                border: `3px solid ${colors.neutral[200]}`,
                borderTopColor: colors.brand.violet[600],
                borderRadius: radii.full,
                animation: "spin 0.8s linear infinite",
                margin: "0 auto 12px",
              }}
            />
            <p style={{ fontSize: typography.fontSize.sm, color: colors.text.muted, margin: 0 }}>
              Verifying...
            </p>
          </div>
        ) : error ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: radii.full,
                background: colors.semantic.error.light,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 12px",
              }}
            >
              <X style={{ width: 24, height: 24, color: colors.semantic.error.main }} />
            </div>
            <p style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary, margin: 0 }}>
              {error}
            </p>
          </div>
        ) : data ? (
          <>
            {/* Status */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radii.lg,
                  background: data.isDoxed
                    ? `linear-gradient(135deg, ${colors.semantic.success.main}, ${colors.semantic.success.dark})`
                    : gradients.brand,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {data.isDoxed ? (
                  <CheckCircle style={{ width: 24, height: 24, color: colors.text.inverse }} />
                ) : (
                  <Shield style={{ width: 24, height: 24, color: colors.text.inverse }} />
                )}
              </div>
              <div>
                <div
                  style={{
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                    color: colors.text.primary,
                  }}
                >
                  {displayName}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    marginTop: "2px",
                  }}
                >
                  <span
                    style={{
                      fontSize: typography.fontSize.sm,
                      fontWeight: typography.fontWeight.semibold,
                      color: data.isDoxed ? colors.semantic.success.main : colors.brand.violet[700],
                    }}
                  >
                    {data.isDoxed ? "Doxed" : "In Progress"}
                  </span>
                  <span style={{ color: colors.text.muted }}>·</span>
                  <span style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary }}>
                    {data.trustUnitCount} trust unit{data.trustUnitCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Stats */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
                padding: "12px",
                background: colors.neutral[50],
                borderRadius: radii.lg,
                marginBottom: "16px",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: typography.fontSize.xs,
                    color: colors.text.muted,
                    marginBottom: "2px",
                  }}
                >
                  Network
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <Users style={{ width: 14, height: 14, color: colors.brand.violet[600] }} />
                  <span
                    style={{
                      fontSize: typography.fontSize.base,
                      fontWeight: typography.fontWeight.bold,
                      color: colors.text.primary,
                    }}
                  >
                    {data.networkSize.toLocaleString()}
                  </span>
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: typography.fontSize.xs,
                    color: colors.text.muted,
                    marginBottom: "2px",
                  }}
                >
                  Verified
                </div>
                <div
                  style={{
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                    color: colors.text.primary,
                  }}
                >
                  {verifiedDate}
                </div>
              </div>
            </div>

            {/* Progress bar for non-doxed */}
            {!data.isDoxed && (
              <div style={{ marginBottom: "16px" }}>
                <div
                  style={{
                    height: "6px",
                    background: colors.neutral[100],
                    borderRadius: radii.full,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, (data.trustUnitCount / DOXED_THRESHOLD) * 100)}%`,
                      background: gradients.brand,
                      borderRadius: radii.full,
                    }}
                  />
                </div>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: typography.fontSize.xs,
                    color: colors.text.muted,
                  }}
                >
                  {data.trustUnitCount}/{DOXED_THRESHOLD} to Doxed
                </p>
              </div>
            )}

            {/* View on Ledger link */}
            <Link
              href={`/ledger/${handle}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "10px",
                background: colors.brand.violet[50],
                borderRadius: radii.lg,
                border: `1px solid ${colors.brand.violet[200]}`,
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.semibold,
                color: colors.brand.violet[700],
                textDecoration: "none",
                transition: `all ${transitions.fast}`,
              }}
            >
              View on The Human Ledger
              <ExternalLink style={{ width: 14, height: 14 }} />
            </Link>
          </>
        ) : null}
      </div>

      <style jsx>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );

  if (variant === "popup") {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "20px",
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        {cardContent}
      </div>
    );
  }

  return cardContent;
}
