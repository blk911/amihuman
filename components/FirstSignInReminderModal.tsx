"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X, Settings, Check } from "lucide-react";
import { colors, gradients, radii, shadows, typography } from "@/lib/design/tokens";

interface Props {
  loginCount: number;
  isAdmin: boolean;
  onDismiss: () => void;
}

const SHOW_UNTIL_LOGIN_COUNT = 3;

export function FirstSignInReminderModal({ loginCount, isAdmin, onDismiss }: Props) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Don't show for admins or after 3 logins
    if (isAdmin || loginCount > SHOW_UNTIL_LOGIN_COUNT) {
      return;
    }

    // Check session storage to see if already dismissed this session
    const sessionKey = `first_signin_reminder_dismissed`;
    if (sessionStorage.getItem(sessionKey)) {
      return;
    }

    // Show after a short delay for better UX
    const timer = setTimeout(() => setVisible(true), 500);
    return () => clearTimeout(timer);
  }, [loginCount, isAdmin]);

  const handleDismiss = () => {
    sessionStorage.setItem(`first_signin_reminder_dismissed`, "1");
    setVisible(false);
    onDismiss();
  };

  const handleGoToSettings = () => {
    sessionStorage.setItem(`first_signin_reminder_dismissed`, "1");
    setVisible(false);
    router.push("/settings");
  };

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        background: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "480px",
          background: colors.surface.card,
          borderRadius: radii["2xl"],
          overflow: "hidden",
          boxShadow: shadows.elevated,
          animation: "fadeInScale 0.2s ease-out",
        }}
      >
        {/* Red IMPORTANT banner */}
        <div
          style={{
            background: "#dc2626",
            padding: "16px 20px",
            textAlign: "center",
          }}
        >
          <span
            style={{
              fontSize: "22px",
              fontWeight: 900,
              color: "white",
              letterSpacing: "0.5px",
              textTransform: "uppercase",
            }}
          >
            IMPORTANT:
          </span>
        </div>

        {/* Body */}
        <div style={{ padding: "24px" }}>
          <p
            style={{
              fontSize: typography.fontSize.base,
              color: colors.text.primary,
              lineHeight: 1.7,
              margin: 0,
            }}
          >
            Use the <strong>first name your family and friends actually call you</strong>. 
            If everyone knows you as Kim, use Kim, not Kimberly.
          </p>
          
          <p
            style={{
              fontSize: typography.fontSize.base,
              color: colors.text.primary,
              lineHeight: 1.7,
              margin: "16px 0 0 0",
            }}
          >
            Use your <strong>real last name</strong> and the <strong>personal email address</strong> people know you by.
          </p>

          <p
            style={{
              fontSize: typography.fontSize.base,
              color: colors.text.secondary,
              lineHeight: 1.7,
              margin: "16px 0 0 0",
            }}
          >
            When you invite someone, they'll be asked to recognize you by your photo and your name. 
            This is how you'll connect with the people you love.
          </p>

          {/* Buttons */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              marginTop: "24px",
            }}
          >
            <button
              type="button"
              onClick={handleGoToSettings}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                width: "100%",
                padding: "14px 20px",
                background: gradients.brand,
                color: colors.text.inverse,
                fontSize: typography.fontSize.base,
                fontWeight: typography.fontWeight.bold,
                border: "none",
                borderRadius: radii.lg,
                cursor: "pointer",
                boxShadow: shadows.brand,
              }}
            >
              <Settings style={{ width: 18, height: 18 }} />
              Go to Settings to update my name
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                width: "100%",
                padding: "14px 20px",
                background: colors.surface.muted,
                color: colors.text.secondary,
                fontSize: typography.fontSize.base,
                fontWeight: typography.fontWeight.semibold,
                border: `1px solid ${colors.border.default}`,
                borderRadius: radii.lg,
                cursor: "pointer",
              }}
            >
              <Check style={{ width: 18, height: 18 }} />
              Got it
            </button>
          </div>

          {/* Login count indicator */}
          <p
            style={{
              fontSize: typography.fontSize.xs,
              color: colors.text.tertiary,
              textAlign: "center",
              margin: "16px 0 0 0",
            }}
          >
            This reminder will appear on your first {SHOW_UNTIL_LOGIN_COUNT} logins.
          </p>
        </div>
      </div>

      <style jsx global>{`
        @keyframes fadeInScale {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </div>
  );
}
