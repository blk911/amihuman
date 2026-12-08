"use client";

import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";
import { WELCOME_COPY } from "@/lib/invite/welcomeCopy";
import { Heart } from "lucide-react";

interface WelcomeModalProps {
  onDismiss: () => void;
}

export function WelcomeModal({ onDismiss }: WelcomeModalProps) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(30, 27, 75, 0.7)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "520px",
          maxHeight: "90vh",
          overflowY: "auto",
          background: colors.surface.card,
          borderRadius: radii["2xl"],
          boxShadow: shadows.elevated,
          position: "relative",
        }}
      >
        {/* Header with purple gradient */}
        <div
          style={{
            background: gradients.brand,
            padding: "28px 28px 24px",
            borderTopLeftRadius: radii["2xl"],
            borderTopRightRadius: radii["2xl"],
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: radii.full,
              background: "rgba(255,255,255,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
              border: "2px solid rgba(255,255,255,0.3)",
            }}
          >
            <Heart
              style={{ width: 28, height: 28, color: "white", fill: "white" }}
            />
          </div>
          <h1
            style={{
              fontSize: typography.fontSize["2xl"],
              fontWeight: typography.fontWeight.extrabold,
              color: "white",
              margin: 0,
              letterSpacing: typography.letterSpacing.tight,
              lineHeight: 1.2,
            }}
          >
            {WELCOME_COPY.title}
          </h1>
        </div>

        {/* Letter body */}
        <div
          style={{
            padding: "28px",
          }}
        >
          {/* Greeting */}
          <p
            style={{
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.semibold,
              color: colors.text.primary,
              margin: "0 0 20px",
              lineHeight: 1.5,
            }}
          >
            {WELCOME_COPY.greeting}
          </p>

          {/* Body paragraphs */}
          {WELCOME_COPY.paragraphs.map((paragraph, index) => (
            <p
              key={index}
              style={{
                fontSize: typography.fontSize.base,
                color: colors.text.secondary,
                margin: "0 0 16px",
                lineHeight: 1.7,
              }}
            >
              {paragraph}
            </p>
          ))}

          {/* Sign-off */}
          <p
            style={{
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.semibold,
              fontStyle: "italic",
              color: colors.text.primary,
              margin: "24px 0 28px",
              lineHeight: 1.5,
            }}
          >
            {WELCOME_COPY.signoff}
          </p>

          {/* CTA Button */}
          <button
            onClick={onDismiss}
            style={{
              width: "100%",
              height: "52px",
              border: "none",
              borderRadius: radii.lg,
              background: gradients.brand,
              color: colors.text.inverse,
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.extrabold,
              cursor: "pointer",
              boxShadow: shadows.brand,
              transition: `all ${transitions.fast}`,
            }}
          >
            {WELCOME_COPY.buttonText}
          </button>
        </div>
      </div>
    </div>
  );
}
