"use client";
// app/(auth)/register/page.tsx

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Shield, Eye, EyeOff, Upload, ArrowLeft, Camera } from "lucide-react";

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: "46px",
  padding: "0 14px",
  border: "1.5px solid #e7e5e4",
  borderRadius: "10px",
  fontSize: "15px",
  outline: "none",
  transition: "border-color 0.15s",
};

const labelStyle: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: 700,
  color: "#57534e",
  display: "block",
  marginBottom: "6px",
};

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("token") ?? undefined;
  const prefillEmail = searchParams.get("email") ?? "";
  const [requiresDob, setRequiresDob] = useState(false);
  const [minorInvite, setMinorInvite] = useState(false);
  const [adultChildInvite, setAdultChildInvite] = useState(false);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: prefillEmail,
    password: "",
  });
  const [dob, setDob] = useState({ month: "", day: "", year: "" });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!inviteToken) return;
    fetch(`/api/invite/${inviteToken}?forRegister=1`)
      .then((r) => r.json())
      .then((data) => {
        if (data.requiresDateOfBirth) setRequiresDob(true);
        if (data.isMinorInvite) setMinorInvite(true);
        if (data.isAdultChildInvite) setAdultChildInvite(true);
      })
      .catch(() => undefined);
  }, [inviteToken]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!photoFile) {
      setLoading(false);
      setError("A selfie is required — add a photo to complete registration.");
      return;
    }

    const dobString =
      dob.year.length === 4 && dob.month && dob.day
        ? `${dob.year}-${dob.month.padStart(2, "0")}-${dob.day.padStart(2, "0")}`
        : undefined;

    if ((requiresDob || minorInvite || adultChildInvite) && !dobString) {
      setLoading(false);
      setError(
        minorInvite
          ? "Date of birth is required for this invite."
          : "Date of birth is required for this invite.",
      );
      return;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, dateOfBirth: dobString, inviteToken }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Registration failed");
        return;
      }

      if (photoFile) {
        const fd = new FormData();
        fd.append("photo", photoFile);
        await fetch("/api/profile/photo", { method: "POST", body: fd });
      }

      router.push("/dashboard");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <div style={{ padding: "32px 36px" }}>
      {/* Back */}
      <button
        type="button"
        onClick={() => router.push("/")}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: "13px",
          fontWeight: 600,
          color: "#78716c",
          padding: 0,
          marginBottom: "24px",
        }}
      >
        <ArrowLeft style={{ width: 14, height: 14 }} />
        Back
      </button>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "24px" }}>
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: "16px",
            background: "linear-gradient(135deg, #7c3aed, #c026d3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}
        >
          <Shield style={{ width: 26, height: 26, color: "white" }} />
        </div>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#1c1917", margin: "0 0 6px" }}>
          {inviteToken ? "Join the network" : "Create your account"}
        </h1>
        <p style={{ fontSize: "14px", color: "#78716c", margin: 0, lineHeight: 1.5 }}>
          {inviteToken
            ? minorInvite
              ? "Complete your invitation to join."
              : adultChildInvite
                ? "Join as an adult family member."
                : "Complete your invitation"
            : "You'll be the founding member"}
        </p>
      </div>

      {error && (
        <div
          style={{
            background: "#fef2f2",
            borderLeft: "4px solid #dc2626",
            borderRadius: "10px",
            padding: "12px 14px",
            fontSize: "13px",
            color: "#991b1b",
            marginBottom: "20px",
            lineHeight: 1.5,
          }}
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* Photo upload */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
          <div style={{ position: "relative" }}>
            <div
              style={{
                width: 88,
                height: 88,
                borderRadius: "50%",
                overflow: "hidden",
                background: photoFile ? "transparent" : "#faf5ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: photoFile ? "3px solid #7c3aed" : "3px dashed #c4b5fd",
              }}
            >
              {photoPreview ? (
                <img src={photoPreview} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <Camera style={{ width: 32, height: 32, color: "#a78bfa" }} />
              )}
            </div>
            <label
              htmlFor="photo-upload"
              style={{
                position: "absolute",
                bottom: -4,
                right: -4,
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: "#7c3aed",
                color: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(124,58,237,0.3)",
              }}
            >
              <Upload style={{ width: 14, height: 14 }} />
            </label>
            <input
              id="photo-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              style={{ display: "none" }}
            />
          </div>
          <div
            style={{
              fontSize: "12px",
              fontWeight: 700,
              color: photoFile ? "#16a34a" : "#dc2626",
              textAlign: "center",
            }}
          >
            {photoFile ? "✓ Photo added" : "Required — add a selfie"}
          </div>
          <p style={{ fontSize: "12px", color: "#78716c", textAlign: "center", margin: 0 }}>
            This photo is used for identity verification.
          </p>
        </div>

        {/* Name row */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div>
            <label style={labelStyle}>First name</label>
            <input
              type="text"
              placeholder="Jane"
              value={form.firstName}
              onChange={set("firstName")}
              required
              autoComplete="given-name"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Last name</label>
            <input
              type="text"
              placeholder="Smith"
              value={form.lastName}
              onChange={set("lastName")}
              required
              autoComplete="family-name"
              style={inputStyle}
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label style={labelStyle}>Email</label>
          <input
            type="email"
            placeholder="jane@example.com"
            value={form.email}
            onChange={set("email")}
            required
            readOnly={!!prefillEmail}
            autoComplete="email"
            style={{ ...inputStyle, background: prefillEmail ? "#f9fafb" : "white", color: prefillEmail ? "#78716c" : "inherit" }}
          />
          {prefillEmail && (
            <p style={{ fontSize: "12px", color: "#a8a29e", marginTop: "4px" }}>
              This is the email your invite was sent to
            </p>
          )}
        </div>

        {/* Password */}
        <div>
          <label style={labelStyle}>Password</label>
          <div style={{ position: "relative" }}>
            <input
              type={showPassword ? "text" : "password"}
              placeholder="At least 8 characters"
              value={form.password}
              onChange={set("password")}
              required
              minLength={8}
              autoComplete="new-password"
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

        {/* Date of birth - only show if required or optional */}
        <div>
          <label style={labelStyle}>
            Date of birth{" "}
            {!requiresDob && !minorInvite && !adultChildInvite && (
              <span style={{ color: "#a8a29e", fontWeight: 400 }}>(optional)</span>
            )}
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 2fr", gap: "8px" }}>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Month"
              maxLength={2}
              value={dob.month}
              onChange={(e) => setDob((d) => ({ ...d, month: e.target.value.replace(/\D/g, "") }))}
              autoComplete="bday-month"
              style={inputStyle}
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Day"
              maxLength={2}
              value={dob.day}
              onChange={(e) => setDob((d) => ({ ...d, day: e.target.value.replace(/\D/g, "") }))}
              autoComplete="bday-day"
              style={inputStyle}
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Year"
              maxLength={4}
              value={dob.year}
              onChange={(e) => setDob((d) => ({ ...d, year: e.target.value.replace(/\D/g, "") }))}
              autoComplete="bday-year"
              style={inputStyle}
            />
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
          {loading ? "Creating account…" : "Create Account →"}
        </button>
      </form>

      <p style={{ textAlign: "center", fontSize: "14px", color: "#78716c", marginTop: "24px", paddingBottom: "8px" }}>
        Already have an account?{" "}
        <Link href="/login" style={{ color: "#7c3aed", fontWeight: 700, textDecoration: "none" }}>
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div style={{ padding: "36px 40px", textAlign: "center", color: "#6b7280" }}>Loading…</div>}>
      <RegisterForm />
    </Suspense>
  );
}
