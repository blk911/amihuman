"use client";
// app/(auth)/login/page.tsx

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Shield, Eye, EyeOff, CheckCircle, ArrowLeft } from "lucide-react";

type View = "login" | "forgot" | "forgot-sent";

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: "46px",
  padding: "0 14px",
  border: "1.5px solid #e7e5e4",
  borderRadius: "10px",
  fontSize: "15px",
  outline: "none",
  transition: "border-color 0.15s, box-shadow 0.15s",
};

const labelStyle: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: 700,
  color: "#57534e",
  display: "block",
  marginBottom: "6px",
};

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>("login");

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Forgot password state
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");

  useEffect(() => {
    if (searchParams.get("forgot") === "1") {
      setView("forgot");
      const em = searchParams.get("email");
      if (em) setResetEmail(em);
    }
  }, [searchParams]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Login failed"); return; }
      const dest = data.user?.role === "founder" || data.user?.role === "admin" ? "/admin" : "/dashboard";
      router.push(dest);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetLoading(true);
    setResetError("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail }),
      });
      if (!res.ok) {
        const data = await res.json();
        setResetError(data.error ?? "Something went wrong.");
        return;
      }
      setView("forgot-sent");
    } catch {
      setResetError("Network error — please try again.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div style={{ padding: "32px 36px" }}>
      {/* Back link */}
      <Link 
        href="/" 
        style={{ 
          display: "inline-flex", 
          alignItems: "center", 
          gap: "6px", 
          color: "#78716c", 
          fontSize: "13px", 
          fontWeight: 600, 
          textDecoration: "none", 
          marginBottom: "24px",
        }}
      >
        <ArrowLeft style={{ width: 14, height: 14 }} />
        Back to home
      </Link>

      {/* ── LOGIN ─────────────────────────────────────────────── */}
      {view === "login" && (
        <>
          {/* Header */}
          <div style={{ textAlign: "center", marginBottom: "28px" }}>
            <div style={{ 
              width: 52, 
              height: 52, 
              borderRadius: "16px", 
              background: "linear-gradient(135deg, #7c3aed, #c026d3)", 
              display: "flex", 
              alignItems: "center", 
              justifyContent: "center", 
              margin: "0 auto 16px",
            }}>
              <Shield style={{ width: 26, height: 26, color: "white" }} />
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#1c1917", margin: "0 0 4px" }}>
              Welcome back
            </h1>
            <p style={{ fontSize: "14px", color: "#78716c", margin: 0 }}>
              Sign in to your network
            </p>
          </div>

          {error && (
            <div style={{ 
              background: "#fef2f2", 
              borderLeft: "4px solid #dc2626", 
              borderRadius: "10px", 
              padding: "12px 14px", 
              fontSize: "14px", 
              color: "#991b1b", 
              marginBottom: "16px", 
              fontWeight: 500,
            }}>
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label style={labelStyle}>Email</label>
              <input
                type="email"
                placeholder="jane@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                autoFocus
                style={inputStyle}
              />
            </div>

            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>Password</label>
                <button
                  type="button"
                  onClick={() => { setResetEmail(email); setView("forgot"); setError(""); }}
                  style={{ 
                    fontSize: "12px", 
                    fontWeight: 600, 
                    color: "#7c3aed", 
                    background: "none", 
                    border: "none", 
                    cursor: "pointer", 
                    padding: 0,
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  style={{ ...inputStyle, paddingRight: "44px" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{ 
                    position: "absolute", 
                    right: "12px", 
                    top: "50%", 
                    transform: "translateY(-50%)", 
                    background: "none", 
                    border: "none", 
                    cursor: "pointer", 
                    color: "#a8a29e",
                    display: "flex",
                  }}
                >
                  {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ 
                height: "48px", 
                background: "linear-gradient(135deg, #7c3aed, #c026d3)", 
                color: "white", 
                fontWeight: 700, 
                borderRadius: "12px", 
                fontSize: "15px", 
                border: "none", 
                cursor: "pointer", 
                opacity: loading ? 0.75 : 1, 
                marginTop: "4px",
                boxShadow: "0 8px 24px rgba(124,58,237,0.25)",
              }}
            >
              {loading ? "Signing in…" : "Sign In →"}
            </button>
          </form>

          <p style={{ textAlign: "center", fontSize: "14px", color: "#78716c", marginTop: "24px" }}>
            Don't have an account?{" "}
            <Link href="/register" style={{ color: "#7c3aed", fontWeight: 700, textDecoration: "none" }}>
              Get started
            </Link>
          </p>
        </>
      )}

      {/* ── FORGOT PASSWORD ────────────────────────────────────── */}
      {view === "forgot" && (
        <>
          <div style={{ textAlign: "center", marginBottom: "24px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#1c1917", margin: "0 0 6px" }}>
              Reset password
            </h1>
            <p style={{ fontSize: "14px", color: "#78716c", margin: 0, lineHeight: 1.5 }}>
              Enter your email and we'll send a reset link.
            </p>
          </div>

          {resetError && (
            <div style={{ 
              background: "#fef2f2", 
              border: "1px solid #fecaca", 
              borderRadius: "10px", 
              padding: "12px 14px", 
              fontSize: "14px", 
              color: "#dc2626", 
              fontWeight: 500, 
              marginBottom: "14px",
            }}>
              {resetError}
            </div>
          )}

          <form onSubmit={handleForgot} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={labelStyle}>Email address</label>
              <input
                type="email"
                placeholder="jane@example.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
                autoFocus
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={resetLoading}
              style={{ 
                height: "48px", 
                background: "linear-gradient(135deg, #7c3aed, #c026d3)", 
                color: "white", 
                fontWeight: 700, 
                borderRadius: "12px", 
                fontSize: "15px", 
                border: "none", 
                cursor: "pointer", 
                opacity: resetLoading ? 0.75 : 1,
                boxShadow: "0 8px 24px rgba(124,58,237,0.25)",
              }}
            >
              {resetLoading ? "Sending…" : "Send reset link"}
            </button>
          </form>

          <button
            onClick={() => setView("login")}
            style={{ 
              display: "flex", 
              alignItems: "center", 
              justifyContent: "center",
              gap: "6px",
              width: "100%", 
              marginTop: "16px", 
              background: "none", 
              border: "none", 
              cursor: "pointer", 
              fontSize: "14px", 
              color: "#78716c", 
              fontWeight: 600,
            }}
          >
            <ArrowLeft style={{ width: 14, height: 14 }} />
            Back to login
          </button>
        </>
      )}

      {/* ── SENT CONFIRMATION ──────────────────────────────────── */}
      {view === "forgot-sent" && (
        <div style={{ textAlign: "center", padding: "8px 0" }}>
          <CheckCircle style={{ width: 56, height: 56, color: "#16a34a", margin: "0 auto 16px" }} />
          <h2 style={{ fontSize: "22px", fontWeight: 800, color: "#1c1917", margin: "0 0 10px" }}>
            Check your email
          </h2>
          <p style={{ fontSize: "14px", color: "#78716c", lineHeight: 1.6, margin: "0 0 24px" }}>
            If <strong>{resetEmail}</strong> is in our system, a reset link is on its way.
          </p>
          <button
            onClick={() => { setView("login"); setResetEmail(""); }}
            style={{ 
              height: "46px", 
              width: "100%", 
              background: "#1c1917", 
              color: "white", 
              fontWeight: 700, 
              borderRadius: "12px", 
              fontSize: "14px", 
              border: "none", 
              cursor: "pointer",
            }}
          >
            Back to login
          </button>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "48px 40px", textAlign: "center", color: "#78716c", fontSize: "14px" }}>
          Loading…
        </div>
      }
    >
      <LoginPageInner />
    </Suspense>
  );
}
