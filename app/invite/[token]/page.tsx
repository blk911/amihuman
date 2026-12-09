"use client";
// app/invite/[token]/page.tsx
// The "Who Am I?" identity challenge page

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Shield, ShieldCheck, AlertTriangle, CheckCircle } from "lucide-react";
import Link from "next/link";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";
import { WelcomeModal } from "@/components/invite/WelcomeModal";

type InviteInfo = {
  inviteId: string;
  recipientEmail: string;
  senderPhotoUrl: string | null;
  expiresAt: string;
  attemptsLeft: number;
};

type Stage = "loading" | "welcome" | "challenge" | "success" | "expired" | "not_found";

export default function InviteChallengePage() {
  const { token } = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Check for preview mode (either welcome-preview token or ?preview=1)
  const isPreviewMode = token === "welcome-preview" || searchParams.get("preview") === "1";

  const [stage, setStage] = useState<Stage>("loading");
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [guessedName, setGuessedName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState(3);

  // Check if welcome was already dismissed for this token
  const getWelcomeDismissedKey = (t: string) => `welcome_dismissed_${t}`;
  const wasWelcomeDismissed = () => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(getWelcomeDismissedKey(token)) === "true";
  };
  const markWelcomeDismissed = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(getWelcomeDismissedKey(token), "true");
    }
  };

  const handleWelcomeDismiss = () => {
    markWelcomeDismissed();
    setStage("challenge");
  };

  // Load invite info
  useEffect(() => {
    // Preview mode: skip API call and show welcome directly
    if (isPreviewMode) {
      setStage("welcome");
      return;
    }

    fetch(`/api/invite/${token}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setStage("not_found");
        } else if (data.redirectToRegister && data.status === "in_process") {
          // In-process invite: skip welcome/challenge, go straight to registration
          router.push(`/register?token=${token}&email=${encodeURIComponent(data.recipientEmail)}`);
        } else {
          setInvite(data);
          setAttemptsLeft(data.attemptsLeft);
          // Show welcome modal if not dismissed, otherwise go straight to challenge
          if (wasWelcomeDismissed()) {
            setStage("challenge");
          } else {
            setStage("welcome");
          }
        }
      })
      .catch(() => setStage("not_found"));
  }, [token, isPreviewMode, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg("");

    try {
      const res = await fetch(`/api/invite/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guessedName }),
      });
      const data = await res.json();

      if (data.success) {
        setStage("success");
        // Redirect to register after 2s
        setTimeout(() => {
          router.push(
            `/register?token=${token}&email=${encodeURIComponent(invite?.recipientEmail ?? "")}`
          );
        }, 2000);
      } else {
        setAttemptsLeft(data.attemptsLeft);
        if (data.reason === "expired" || data.attemptsLeft === 0) {
          setStage("expired");
        } else {
          setErrorMsg(data.message);
        }
      }
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Loading ──────────────────────────────────────────────
  if (stage === "loading") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: colors.surface.page }}>
        <div style={{ color: colors.text.muted, fontSize: typography.fontSize.sm }}>Loading your invite…</div>
      </div>
    );
  }

  // ── Welcome modal ────────────────────────────────────────
  if (stage === "welcome") {
    // In preview mode, clicking the button just resets to welcome (no challenge behind it)
    const handlePreviewDismiss = () => {
      if (isPreviewMode) {
        // Stay on welcome in preview mode, just show a brief confirmation
        alert("In preview mode — normally this would proceed to the identity challenge.");
        return;
      }
      handleWelcomeDismiss();
    };

    return (
      <div style={{ minHeight: "100vh", background: colors.surface.page }}>
        <WelcomeModal onDismiss={handlePreviewDismiss} />
      </div>
    );
  }

  // ── Not found / expired ──────────────────────────────────
  if (stage === "not_found" || stage === "expired") {
    const wasLockedByGuesses = stage === "expired" && attemptsLeft === 0;
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: colors.surface.page, padding: "24px" }}>
        <div style={{ maxWidth: "400px", width: "100%", textAlign: "center", background: colors.surface.card, borderRadius: radii["2xl"], padding: "32px", boxShadow: shadows.elevated }}>
          <div style={{ width: 48, height: 48, borderRadius: radii.full, background: colors.semantic.error.light, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <AlertTriangle style={{ width: 24, height: 24, color: colors.semantic.error.main }} />
          </div>
          <h1 style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary, margin: "0 0 8px" }}>
            {wasLockedByGuesses ? "Invite locked" : stage === "expired" ? "Invite expired" : "Invite not found"}
          </h1>
          <p style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary, margin: "0 0 8px" }}>
            {wasLockedByGuesses
              ? "This invite was locked because the name didn't match after 3 attempts."
              : stage === "expired"
                ? "This invite has expired."
                : "This invite link is invalid or has already been used."}
          </p>
          <p style={{ fontSize: typography.fontSize.sm, color: colors.text.muted, margin: "0 0 20px" }}>
            {wasLockedByGuesses
              ? "Ask the person who invited you to request a reset from their sent invites list."
              : "Ask the person who invited you to send a new invite."}
          </p>
          <Link href="/" style={{ display: "block", padding: "12px 20px", background: colors.surface.muted, border: `1px solid ${colors.border.default}`, borderRadius: radii.lg, color: colors.text.primary, fontWeight: typography.fontWeight.semibold, fontSize: typography.fontSize.sm, textDecoration: "none" }}>
            Go to AMIHUMAN.NET
          </Link>
        </div>
      </div>
    );
  }

  // ── Success ──────────────────────────────────────────────
  if (stage === "success") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: colors.surface.page, padding: "24px" }}>
        <div style={{ maxWidth: "400px", width: "100%", textAlign: "center", background: colors.surface.card, borderRadius: radii["2xl"], padding: "32px", boxShadow: shadows.elevated }}>
          <div style={{ width: 48, height: 48, borderRadius: radii.full, background: colors.semantic.success.light, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <CheckCircle style={{ width: 24, height: 24, color: colors.semantic.success.main }} />
          </div>
          <h1 style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary, margin: "0 0 8px" }}>Identity confirmed!</h1>
          <p style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary, margin: "0 0 16px" }}>
            You're in. Setting up your account now…
          </p>
          <div style={{ width: 24, height: 24, border: `2px solid ${colors.neutral[300]}`, borderTopColor: colors.brand.violet[700], borderRadius: radii.full, margin: "0 auto", animation: "spin 0.8s linear infinite" }} />
          <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  // ── Challenge ────────────────────────────────────────────
  const inputStyle: React.CSSProperties = {
    height: "50px",
    border: `1.5px solid ${colors.border.default}`,
    borderRadius: radii.md,
    padding: "0 16px",
    fontSize: typography.fontSize.lg,
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
    textAlign: "center",
    transition: `border-color ${transitions.fast}, box-shadow ${transitions.fast}`,
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: colors.surface.page }}>
      {/* Nav */}
      <nav style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "20px 24px", borderBottom: `1px solid ${colors.border.default}`, background: colors.surface.card }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", color: colors.text.primary }}>
          <Shield style={{ width: 20, height: 20, color: colors.brand.violet[700] }} />
          <span style={{ fontWeight: typography.fontWeight.bold, letterSpacing: typography.letterSpacing.tight }}>AMIHUMAN.NET</span>
        </div>
      </nav>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
        <div style={{ maxWidth: "420px", width: "100%", background: colors.surface.card, borderRadius: radii["2xl"], padding: "32px", boxShadow: shadows.elevated }}>
          {/* Security badge */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: typography.fontSize.xs, color: colors.text.tertiary, background: colors.brand.violet[50], borderRadius: radii.lg, padding: "8px 12px", marginBottom: "24px" }}>
            <ShieldCheck style={{ width: 14, height: 14, color: colors.semantic.success.main }} />
            Identity verification required to join
          </div>

          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <h1 style={{ fontSize: typography.fontSize["2xl"], fontWeight: typography.fontWeight.bold, color: colors.text.primary, margin: "0 0 8px", letterSpacing: typography.letterSpacing.tight }}>
              Who invited you?
            </h1>
            <p style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary, margin: 0 }}>
              Identify the person in this photo to join their network.
            </p>
          </div>

          {/* Sender photo */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
            <div style={{ width: 128, height: 128, borderRadius: radii.full, overflow: "hidden", border: `4px solid ${colors.brand.violet[200]}`, background: colors.neutral[100], boxShadow: shadows.brand }}>
              {invite?.senderPhotoUrl ? (
                <img
                  src={invite.senderPhotoUrl}
                  alt="Who is this person?"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "48px", color: colors.neutral[300] }}>
                  👤
                </div>
              )}
            </div>
            <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted }}>Do you recognise this person?</p>
          </div>

          {/* Attempt counter */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "20px" }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: radii.full,
                  background: i < attemptsLeft ? colors.brand.violet[700] : colors.neutral[200],
                  transition: `background ${transitions.fast}`,
                }}
              />
            ))}
            <span style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginLeft: "4px" }}>
              {attemptsLeft} attempt{attemptsLeft !== 1 ? "s" : ""} remaining
            </span>
          </div>

          {/* Name input */}
          <form onSubmit={handleSubmit}>
            {errorMsg && (
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", background: colors.semantic.error.light, borderLeft: `4px solid ${colors.semantic.error.main}`, color: colors.semantic.error.main, padding: "12px 14px", borderRadius: radii.md, fontSize: typography.fontSize.sm, marginBottom: "16px" }}>
                <AlertTriangle style={{ width: 16, height: 16, marginTop: "2px", flexShrink: 0 }} />
                {errorMsg}
              </div>
            )}

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: colors.text.secondary, marginBottom: "6px" }}>Type their name</label>
              <input
                type="text"
                placeholder="e.g. Grandma Sue or Susan Smith"
                value={guessedName}
                onChange={(e) => setGuessedName(e.target.value)}
                required
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = colors.brand.violet[400]; e.currentTarget.style.boxShadow = `0 0 0 3px ${colors.brand.violet[100]}`; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = colors.border.default; e.currentTarget.style.boxShadow = "none"; }}
              />
              <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "6px", textAlign: "center" }}>
                First name, last name, or nickname all work
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !guessedName.trim()}
              style={{
                width: "100%",
                height: "48px",
                border: "none",
                borderRadius: radii.lg,
                background: guessedName.trim() ? gradients.brand : colors.neutral[300],
                color: colors.text.inverse,
                fontSize: typography.fontSize.base,
                fontWeight: typography.fontWeight.extrabold,
                cursor: guessedName.trim() ? "pointer" : "not-allowed",
                opacity: submitting ? 0.75 : 1,
                boxShadow: guessedName.trim() ? shadows.brand : "none",
                transition: `all ${transitions.fast}`,
              }}
            >
              {submitting ? "Checking…" : "That's who it is →"}
            </button>
          </form>

          <p style={{ textAlign: "center", fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "20px" }}>
            Don't recognise this person? Simply ignore this email.
          </p>
        </div>
      </div>
    </div>
  );
}
