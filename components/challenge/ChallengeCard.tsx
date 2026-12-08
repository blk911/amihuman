"use client";

import { useState } from "react";
import { Camera, Calendar, HelpCircle, Lock, AlertTriangle } from "lucide-react";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";

export type ChallengeType = "photo" | "date" | "question";

export interface ChallengeConfig {
  type: ChallengeType;
  /** For photo challenges: the image URL to identify */
  imageUrl?: string;
  /** For question challenges: the prompt to answer */
  question?: string;
  /** Hint text shown below the input */
  hint?: string;
  /** Maximum attempts before challenge expires */
  maxAttempts: number;
  /** Current attempt count */
  attemptsUsed: number;
}

interface ChallengeCardProps {
  config: ChallengeConfig;
  onSubmit: (answer: string) => Promise<{ success: boolean; message?: string }>;
  onExpired?: () => void;
}

function AttemptIndicator({ max, used }: { max: number; used: number }) {
  const remaining = max - used;
  
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px", justifyContent: "center", marginBottom: "16px" }}>
      {Array.from({ length: max }).map((_, i) => (
        <div
          key={i}
          style={{
            width: 8,
            height: 8,
            borderRadius: radii.full,
            background: i < remaining ? colors.brand.violet[700] : colors.neutral[200],
            transition: `background ${transitions.fast}`,
          }}
        />
      ))}
      <span style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginLeft: "4px" }}>
        {remaining} attempt{remaining !== 1 ? "s" : ""} remaining
      </span>
    </div>
  );
}

function PhotoChallenge({
  imageUrl,
  hint,
  answer,
  setAnswer,
  error,
}: {
  imageUrl?: string;
  hint?: string;
  answer: string;
  setAnswer: (v: string) => void;
  error: string;
}) {
  return (
    <>
      {/* Photo display */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
        <div
          style={{
            width: 140,
            height: 140,
            borderRadius: radii.full,
            overflow: "hidden",
            border: `4px solid ${colors.brand.violet[200]}`,
            background: colors.neutral[100],
            boxShadow: shadows.brand,
          }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt="Identify this person" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Camera style={{ width: 48, height: 48, color: colors.neutral[400] }} />
            </div>
          )}
        </div>
      </div>

      {/* Input */}
      <div style={{ marginBottom: "12px" }}>
        <label style={{ display: "block", fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: colors.text.secondary, marginBottom: "6px" }}>
          Who is this person?
        </label>
        <input
          type="text"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Type their name..."
          autoFocus
          autoComplete="off"
          style={{
            width: "100%",
            height: "50px",
            border: `1.5px solid ${error ? colors.semantic.error.main : colors.border.default}`,
            borderRadius: radii.md,
            padding: "0 16px",
            fontSize: typography.fontSize.lg,
            textAlign: "center",
            outline: "none",
            transition: `border-color ${transitions.fast}`,
          }}
        />
        {hint && (
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "6px", textAlign: "center" }}>
            {hint}
          </p>
        )}
      </div>
    </>
  );
}

function DateChallenge({
  question,
  hint,
  answer,
  setAnswer,
  error,
}: {
  question?: string;
  hint?: string;
  answer: string;
  setAnswer: (v: string) => void;
  error: string;
}) {
  return (
    <>
      {/* Calendar icon */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
        <div
          style={{
            width: 80,
            height: 80,
            borderRadius: radii.xl,
            background: gradients.brand,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: shadows.brand,
          }}
        >
          <Calendar style={{ width: 36, height: 36, color: colors.text.inverse }} />
        </div>
      </div>

      {/* Question */}
      <p style={{ fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.semibold, color: colors.text.primary, textAlign: "center", marginBottom: "16px" }}>
        {question || "What date is significant to you both?"}
      </p>

      {/* Input */}
      <div style={{ marginBottom: "12px" }}>
        <input
          type="text"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="e.g. March 15, 2020 or 03/15/2020"
          autoFocus
          autoComplete="off"
          style={{
            width: "100%",
            height: "50px",
            border: `1.5px solid ${error ? colors.semantic.error.main : colors.border.default}`,
            borderRadius: radii.md,
            padding: "0 16px",
            fontSize: typography.fontSize.base,
            textAlign: "center",
            outline: "none",
            transition: `border-color ${transitions.fast}`,
          }}
        />
        {hint && (
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "6px", textAlign: "center" }}>
            {hint}
          </p>
        )}
      </div>
    </>
  );
}

function QuestionChallenge({
  question,
  hint,
  answer,
  setAnswer,
  error,
}: {
  question?: string;
  hint?: string;
  answer: string;
  setAnswer: (v: string) => void;
  error: string;
}) {
  return (
    <>
      {/* Question icon */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
        <div
          style={{
            width: 80,
            height: 80,
            borderRadius: radii.xl,
            background: `linear-gradient(135deg, ${colors.brand.fuchsia[600]}, ${colors.brand.violet[700]})`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: `0 8px 24px ${colors.brand.fuchsia[600]}40`,
          }}
        >
          <HelpCircle style={{ width: 36, height: 36, color: colors.text.inverse }} />
        </div>
      </div>

      {/* Question */}
      <p style={{ fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.semibold, color: colors.text.primary, textAlign: "center", marginBottom: "16px" }}>
        {question || "Answer the question only the inviter would know:"}
      </p>

      {/* Input */}
      <div style={{ marginBottom: "12px" }}>
        <input
          type="text"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Type your answer..."
          autoFocus
          autoComplete="off"
          style={{
            width: "100%",
            height: "50px",
            border: `1.5px solid ${error ? colors.semantic.error.main : colors.border.default}`,
            borderRadius: radii.md,
            padding: "0 16px",
            fontSize: typography.fontSize.base,
            textAlign: "center",
            outline: "none",
            transition: `border-color ${transitions.fast}`,
          }}
        />
        {hint && (
          <p style={{ fontSize: typography.fontSize.xs, color: colors.text.muted, marginTop: "6px", textAlign: "center" }}>
            {hint}
          </p>
        )}
      </div>
    </>
  );
}

export function ChallengeCard({ config, onSubmit, onExpired }: ChallengeCardProps) {
  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [attemptsUsed, setAttemptsUsed] = useState(config.attemptsUsed);

  const remaining = config.maxAttempts - attemptsUsed;
  const isExpired = remaining <= 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim() || submitting || isExpired) return;

    setSubmitting(true);
    setError("");

    try {
      const result = await onSubmit(answer.trim());
      if (!result.success) {
        setAttemptsUsed((prev) => prev + 1);
        if (attemptsUsed + 1 >= config.maxAttempts) {
          onExpired?.();
        } else {
          setError(result.message || "That's not correct. Try again.");
        }
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const getTitle = () => {
    switch (config.type) {
      case "photo":
        return "Identity Challenge";
      case "date":
        return "Date Challenge";
      case "question":
        return "Security Question";
      default:
        return "Verification";
    }
  };

  const getIcon = () => {
    switch (config.type) {
      case "photo":
        return <Camera style={{ width: 20, height: 20 }} />;
      case "date":
        return <Calendar style={{ width: 20, height: 20 }} />;
      case "question":
        return <HelpCircle style={{ width: 20, height: 20 }} />;
      default:
        return <Lock style={{ width: 20, height: 20 }} />;
    }
  };

  if (isExpired) {
    return (
      <div
        style={{
          background: colors.surface.card,
          borderRadius: radii["2xl"],
          padding: "32px",
          boxShadow: shadows.elevated,
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: radii.full,
            background: colors.semantic.error.light,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}
        >
          <AlertTriangle style={{ width: 32, height: 32, color: colors.semantic.error.main }} />
        </div>
        <h2 style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, color: colors.text.primary, margin: "0 0 8px" }}>
          Challenge Expired
        </h2>
        <p style={{ fontSize: typography.fontSize.sm, color: colors.text.tertiary, margin: 0 }}>
          You've used all {config.maxAttempts} attempts. Ask for a new invite.
        </p>
      </div>
    );
  }

  return (
    <div
      style={{
        background: colors.surface.card,
        borderRadius: radii["2xl"],
        padding: "32px",
        boxShadow: shadows.elevated,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "20px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: colors.brand.violet[700],
          }}
        >
          {getIcon()}
        </div>
        <h2 style={{ fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, color: colors.text.primary, margin: 0 }}>
          {getTitle()}
        </h2>
      </div>

      {/* Attempt indicator */}
      <AttemptIndicator max={config.maxAttempts} used={attemptsUsed} />

      {/* Error message */}
      {error && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "8px",
            background: colors.semantic.error.light,
            borderLeft: `4px solid ${colors.semantic.error.main}`,
            color: colors.semantic.error.main,
            padding: "12px 14px",
            borderRadius: radii.md,
            fontSize: typography.fontSize.sm,
            marginBottom: "16px",
          }}
        >
          <AlertTriangle style={{ width: 16, height: 16, marginTop: "2px", flexShrink: 0 }} />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Challenge content based on type */}
        {config.type === "photo" && (
          <PhotoChallenge
            imageUrl={config.imageUrl}
            hint={config.hint || "First name, last name, or nickname"}
            answer={answer}
            setAnswer={setAnswer}
            error={error}
          />
        )}
        {config.type === "date" && (
          <DateChallenge
            question={config.question}
            hint={config.hint || "Format doesn't matter - we'll figure it out"}
            answer={answer}
            setAnswer={setAnswer}
            error={error}
          />
        )}
        {config.type === "question" && (
          <QuestionChallenge
            question={config.question}
            hint={config.hint}
            answer={answer}
            setAnswer={setAnswer}
            error={error}
          />
        )}

        {/* Warning */}
        <div
          style={{
            background: colors.semantic.warning.light,
            border: `1px solid #fed7aa`,
            borderRadius: radii.md,
            padding: "10px 12px",
            fontSize: typography.fontSize.sm,
            color: colors.semantic.warning.dark,
            marginBottom: "16px",
          }}
        >
          ⚠️ {remaining} attempt{remaining !== 1 ? "s" : ""} remaining — if they run out, this invite expires.
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={submitting || !answer.trim()}
          style={{
            width: "100%",
            height: "48px",
            border: "none",
            borderRadius: radii.lg,
            background: answer.trim() ? gradients.brand : colors.neutral[300],
            color: colors.text.inverse,
            fontSize: typography.fontSize.base,
            fontWeight: typography.fontWeight.extrabold,
            cursor: answer.trim() ? "pointer" : "not-allowed",
            opacity: submitting ? 0.75 : 1,
            boxShadow: answer.trim() ? shadows.brand : "none",
            transition: `all ${transitions.fast}`,
          }}
        >
          {submitting ? "Verifying…" : "Confirm →"}
        </button>
      </form>
    </div>
  );
}
