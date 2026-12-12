"use client";

import { Shield, CheckCircle, Users } from "lucide-react";
import { colors, gradients, radii, shadows, typography } from "@/lib/design/tokens";
import { DOXED_THRESHOLD, getVerificationLevel } from "@/lib/trust/config";

interface ValidationStatusIndicatorProps {
  trustUnitCount: number;
  networkSize: number;
  compact?: boolean;
  /** Slim card for the dashboard right rail. */
  rail?: boolean;
}

export function ValidationStatusIndicator({
  trustUnitCount,
  networkSize,
  compact = false,
  rail = false,
}: ValidationStatusIndicatorProps) {
  const verificationLevel = getVerificationLevel(trustUnitCount);
  const isDoxed = verificationLevel === "doxed";

  if (rail) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 10px",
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
              color: isDoxed ? colors.semantic.success.dark : colors.brand.violet[700],
              letterSpacing: "0.04em",
              textTransform: "uppercase",
            }}
          >
            {isDoxed ? "Doxed" : "In Progress"}
          </div>
          <div style={{ fontSize: 11, color: colors.text.tertiary, marginTop: 1 }}>
            {isDoxed
              ? `Network of ${networkSize.toLocaleString()}`
              : `${trustUnitCount}/${DOXED_THRESHOLD} to Doxed`}
          </div>
        </div>
        {isDoxed ? (
          <CheckCircle style={{ width: 16, height: 16, color: colors.semantic.success.main, flexShrink: 0 }} />
        ) : (
          <Shield style={{ width: 16, height: 16, color: colors.brand.violet[700], flexShrink: 0 }} />
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "6px 12px",
          borderRadius: radii.full,
          background: isDoxed ? colors.semantic.success.light : colors.brand.violet[50],
          border: `1px solid ${isDoxed ? colors.semantic.success.main : colors.brand.violet[200]}`,
        }}
      >
        {isDoxed ? (
          <CheckCircle style={{ width: 14, height: 14, color: colors.semantic.success.main }} />
        ) : (
          <Shield style={{ width: 14, height: 14, color: colors.brand.violet[700] }} />
        )}
        <span
          style={{
            fontSize: typography.fontSize.xs,
            fontWeight: typography.fontWeight.bold,
            color: isDoxed ? colors.semantic.success.dark : colors.brand.violet[700],
          }}
        >
          {isDoxed ? "Doxed" : `${trustUnitCount}/${DOXED_THRESHOLD}`}
        </span>
        <span style={{ color: colors.text.muted, fontSize: typography.fontSize.xs }}>·</span>
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          Network of {networkSize.toLocaleString()}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "16px",
        padding: "16px 20px",
        background: colors.surface.card,
        borderRadius: radii.xl,
        border: `1px solid ${colors.border.default}`,
        boxShadow: shadows.card,
      }}
    >
      {/* Status icon */}
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: radii.lg,
          background: isDoxed
            ? `linear-gradient(135deg, ${colors.semantic.success.main}, ${colors.semantic.success.dark})`
            : gradients.brand,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: isDoxed ? `0 4px 12px ${colors.semantic.success.main}40` : shadows.brand,
        }}
      >
        {isDoxed ? (
          <CheckCircle style={{ width: 24, height: 24, color: colors.text.inverse }} />
        ) : (
          <Shield style={{ width: 24, height: 24, color: colors.text.inverse }} />
        )}
      </div>

      {/* Status text */}
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
          <span
            style={{
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.extrabold,
              color: isDoxed ? colors.semantic.success.main : colors.brand.violet[700],
            }}
          >
            {isDoxed ? "Doxed" : "In Progress"}
          </span>
          <span
            style={{
              padding: "2px 8px",
              borderRadius: radii.full,
              background: isDoxed ? colors.semantic.success.light : colors.brand.violet[50],
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.bold,
              color: isDoxed ? colors.semantic.success.dark : colors.brand.violet[700],
            }}
          >
            {trustUnitCount} trust unit{trustUnitCount !== 1 ? "s" : ""}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Users style={{ width: 14, height: 14, color: colors.text.muted }} />
          <span style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary }}>
            Network of {networkSize.toLocaleString()} verified humans
          </span>
        </div>
      </div>

      {/* Progress indicator for non-doxed */}
      {!isDoxed && (
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: typography.fontSize["2xl"],
              fontWeight: typography.fontWeight.black,
              color: colors.brand.violet[700],
              lineHeight: 1,
            }}
          >
            {trustUnitCount}/{DOXED_THRESHOLD}
          </div>
          <div style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>
            to Doxed
          </div>
        </div>
      )}
    </div>
  );
}
