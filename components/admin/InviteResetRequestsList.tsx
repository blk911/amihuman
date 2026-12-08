"use client";

import { useState, useEffect, useCallback } from "react";
import { RefreshCw, Check, X, Mail, AlertCircle } from "lucide-react";
import { colors, radii, shadows, typography } from "@/lib/design/tokens";

type ResetRequest = {
  id: string;
  status: string;
  createdAt: string;
  invite: {
    id: string;
    recipientEmail: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    createdAt: string;
    expiresAt: string;
  };
  requester: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
};

const card: React.CSSProperties = {
  background: colors.surface.card,
  borderRadius: radii["2xl"],
  border: `1px solid ${colors.border.default}`,
  overflow: "hidden",
  boxShadow: shadows.card,
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "16px 20px",
  borderBottom: `1px solid ${colors.border.default}`,
  background: colors.surface.muted,
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
  padding: "16px 20px",
  borderBottom: `1px solid ${colors.border.default}`,
};

const buttonBase: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "8px 14px",
  borderRadius: radii.md,
  fontSize: typography.fontSize.sm,
  fontWeight: typography.fontWeight.semibold,
  border: "none",
  cursor: "pointer",
};

export function InviteResetRequestsList() {
  const [requests, setRequests] = useState<ResetRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/invite-reset-requests");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setRequests(data.requests || []);
    } catch (err) {
      console.error("Failed to fetch reset requests:", err);
      setError("Failed to load reset requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleDecision = async (requestId: string, action: "approve" | "deny") => {
    setProcessing(requestId);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/admin/invite-reset-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to process request");
        return;
      }

      if (action === "approve") {
        if (data.email?.status === "sent") {
          setSuccessMsg("Reset approved and invite email sent!");
        } else {
          setSuccessMsg(`Reset approved. Email failed — Copy Link: ${data.email?.inviteUrl || "N/A"}`);
        }
      } else {
        setSuccessMsg("Request denied.");
      }

      await fetchRequests();
    } catch (err) {
      console.error("Failed to process request:", err);
      setError("Failed to process request");
    } finally {
      setProcessing(null);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <div style={card}>
      <div style={headerStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Mail style={{ width: 18, height: 18, color: colors.brand.violet[700] }} />
          <h3 style={{ margin: 0, fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold, color: colors.text.primary }}>
            Invite Reset Requests
          </h3>
          {requests.length > 0 && (
            <span style={{
              background: colors.semantic.error.main,
              color: "white",
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.bold,
              padding: "2px 8px",
              borderRadius: radii.full,
            }}>
              {requests.length}
            </span>
          )}
        </div>
        <button
          onClick={fetchRequests}
          disabled={loading}
          style={{
            ...buttonBase,
            background: colors.surface.card,
            border: `1px solid ${colors.border.default}`,
            color: colors.text.secondary,
          }}
        >
          <RefreshCw style={{ width: 14, height: 14, animation: loading ? "spin 1s linear infinite" : "none" }} />
        </button>
      </div>

      {error && (
        <div style={{ padding: "12px 20px", background: colors.semantic.error.light, color: colors.semantic.error.main, fontSize: typography.fontSize.sm }}>
          {error}
        </div>
      )}

      {successMsg && (
        <div style={{ padding: "12px 20px", background: colors.semantic.success.light, color: colors.semantic.success.main, fontSize: typography.fontSize.sm }}>
          {successMsg}
        </div>
      )}

      {loading ? (
        <div style={{ padding: "24px 20px", textAlign: "center", color: colors.text.muted }}>
          Loading...
        </div>
      ) : requests.length === 0 ? (
        <div style={{ padding: "24px 20px", textAlign: "center", color: colors.text.muted }}>
          No pending reset requests.
        </div>
      ) : (
        requests.map((req) => (
          <div key={req.id} style={rowStyle}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <span style={{ fontWeight: typography.fontWeight.semibold, color: colors.text.primary }}>
                  {req.requester.firstName} {req.requester.lastName}
                </span>
                <span style={{ color: colors.text.muted, fontSize: typography.fontSize.sm, marginLeft: "8px" }}>
                  ({req.requester.email})
                </span>
              </div>
              <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                Requested {formatDate(req.createdAt)}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "4px 10px",
                background: colors.semantic.error.light,
                color: colors.semantic.error.main,
                borderRadius: radii.md,
                fontSize: typography.fontSize.xs,
                fontWeight: typography.fontWeight.semibold,
              }}>
                <AlertCircle style={{ width: 12, height: 12 }} />
                Locked: {req.invite.attempts}/{req.invite.maxAttempts} attempts
              </span>
              <span style={{ color: colors.text.secondary, fontSize: typography.fontSize.sm }}>
                → {req.invite.recipientEmail}
              </span>
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                onClick={() => handleDecision(req.id, "approve")}
                disabled={processing === req.id}
                style={{
                  ...buttonBase,
                  background: colors.semantic.success.main,
                  color: "white",
                  opacity: processing === req.id ? 0.6 : 1,
                }}
              >
                <Check style={{ width: 14, height: 14 }} />
                Approve & Resend
              </button>
              <button
                onClick={() => handleDecision(req.id, "deny")}
                disabled={processing === req.id}
                style={{
                  ...buttonBase,
                  background: colors.surface.muted,
                  color: colors.text.secondary,
                  border: `1px solid ${colors.border.default}`,
                  opacity: processing === req.id ? 0.6 : 1,
                }}
              >
                <X style={{ width: 14, height: 14 }} />
                Deny
              </button>
            </div>
          </div>
        ))
      )}

      <style jsx global>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
