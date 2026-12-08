"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FormEvent, MouseEvent } from "react";
import Link from "next/link";
import { Check, Eye, EyeOff, LogIn, Mail, Send, Shield, Users, UserCheck } from "lucide-react";
import { ContactModal } from "@/components/marketing/ContactModal";
import { FaqModal } from "@/components/marketing/FaqModal";
import { colors, gradients, radii, shadows, typography, transitions } from "@/lib/design/tokens";

type Modal        = "sign-in" | "join" | "invite-flow" | "send-invite" | null;
type JoinStep     = "invite" | "waitlist" | "success";
type InviteStep   = "email" | "challenge" | "register" | "welcome";

const INVITE_DRAFT_KEY = "vmb_invite_flow_draft";

type InviteFlowDraftV1 = {
  v: 1;
  inviteStep: InviteStep;
  ifEmail: string;
  ifToken: string;
  ifPhoto: string | null;
  ifFirst: string;
  ifLast: string;
  regFirst: string;
  regLast: string;
  regPw: string;
  invitePhotoDataUrl: string | null;
  welcomeName: string;
};

function readInviteDraft(): InviteFlowDraftV1 | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(INVITE_DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as InviteFlowDraftV1;
    if (d.v !== 1 || !d.inviteStep) return null;
    return d;
  } catch {
    return null;
  }
}

function writeInviteDraft(d: InviteFlowDraftV1) {
  try {
    sessionStorage.setItem(INVITE_DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* quota / private mode */
  }
}

function clearInviteDraftStorage() {
  try {
    sessionStorage.removeItem(INVITE_DRAFT_KEY);
  } catch {
    /* noop */
  }
}

async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || "image/jpeg" });
}

const HERO_ACTIONS = [
  { id:"sign-in",    icon:LogIn, label:"Sign In",          sub:"Already a member",      primary: true },
  { id:"invite",     icon:Mail,  label:"Use My Invite",    sub:"Got an invite?",        primary: false },
  { id:"waitlist",   icon:Users, label:"Get an Invite",    sub:"Join the waitlist",     primary: false },
];

function HomeModalShell({
  children,
  maxWidth = "460px",
  onBackdrop,
  cardStyle,
  ariaLabelledBy,
}: {
  children: React.ReactNode;
  maxWidth?: string;
  onBackdrop: (e: MouseEvent<HTMLDivElement>) => void;
  cardStyle?: React.CSSProperties;
  ariaLabelledBy?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onClick={onBackdrop}
      style={{
        position: "fixed", 
        inset: 0, 
        background: "rgba(28, 25, 23, 0.4)", 
        zIndex: 200,
        display: "flex", 
        alignItems: "center", 
        justifyContent: "center", 
        padding: "20px", 
        backdropFilter: "blur(8px)",
      }}
    >
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", 
          maxWidth, 
          background: colors.surface.card, 
          borderRadius: radii["2xl"], 
          padding: "36px 40px",
          boxShadow: shadows.elevated, 
          boxSizing: "border-box",
          ...cardStyle,
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function HomeClient() {
  // -- modal/step state --
  const [modal,       setModal]      = useState<Modal>(null);
  const [joinStep,    setJoinStep]   = useState<JoinStep>("invite");
  const [inviteStep,  setInviteStep] = useState<InviteStep>("email");
  const [faqOpen,     setFaqOpen]    = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  // -- sign-in --
  const [siEmail,  setSiEmail]  = useState("");
  const [siPw,     setSiPw]     = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [siLoading,setSiLoad]   = useState(false);
  const [siError,  setSiErr]    = useState("");

  // -- waitlist --
  const [wFirst, setWFirst] = useState("");
  const [wLast,  setWLast]  = useState("");
  const [wEmail, setWEmail] = useState("");
  const [wPhone, setWPhone] = useState("");
  const [wLoad,  setWLoad]  = useState(false);
  const [wErr,   setWErr]   = useState("");

  // -- invite flow: step 1 - email lookup --
  const [ifEmail,   setIfEmail]   = useState("");
  const [ifLookup,  setIfLookup]  = useState(false);
  const [ifLookErr, setIfLookErr] = useState("");

  // -- invite flow: step 2 - identity challenge --
  const [ifToken,  setIfToken]  = useState("");
  const [ifPhoto,  setIfPhoto]  = useState<string | null>(null);
  const [ifFirst,  setIfFirst]  = useState("");
  const [ifLast,   setIfLast]   = useState("");
  const [ifChallLoad, setIfChallLoad] = useState(false);
  const [ifChallErr,  setIfChallErr]  = useState("");

  // -- invite flow: step 3 - quick register --
  const [regFirst,  setRegFirst]  = useState("");
  const [regLast,   setRegLast]   = useState("");
  const [regPw,     setRegPw]     = useState("");
  const [regPhoto,  setRegPhoto]  = useState<File | null>(null);
  const [regPreview,setRegPreview]= useState<string | null>(null);
  const [showRegPw, setShowRegPw] = useState(false);
  const [regLoad,   setRegLoad]   = useState(false);
  const [regErr,    setRegErr]    = useState("");
  const regPhotoRef = useRef<HTMLInputElement>(null);

  // -- invite flow: step 4 - welcome --
  const [welcomeName, setWelcomeName] = useState("");

  /** Serialized selfie for sessionStorage restore (registration step). */
  const [invitePhotoDataUrl, setInvitePhotoDataUrl] = useState<string | null>(null);

  /** Client-only: avoids SSR mismatch when sessionStorage has a draft. */
  const [inviteResumeVisible, setInviteResumeVisible] = useState(false);

  useEffect(() => {
    setInviteResumeVisible(modal !== "invite-flow" && !!readInviteDraft());
  }, [modal, inviteStep, ifEmail, invitePhotoDataUrl, welcomeName]);

  /** Drop orphaned JWT cookies (session revoked but cookie left) so home sign-in can set a fresh session. */
  useEffect(() => {
    void (async () => {
      try {
        const r = await fetch("/api/auth/me", { credentials: "include" });
        if (r.status === 401) {
          await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  useEffect(() => {
    if (!modal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modal]);

  const hasInviteRegPhoto = !!regPhoto || !!invitePhotoDataUrl;

  const resetInviteFlowState = () => {
    setInviteStep("email");
    setIfEmail("");
    setIfLookErr("");
    setIfLookup(false);
    setIfToken("");
    setIfPhoto(null);
    setIfFirst("");
    setIfLast("");
    setIfChallLoad(false);
    setIfChallErr("");
    setRegFirst("");
    setRegLast("");
    setRegPw("");
    setRegPhoto(null);
    setRegPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
    setInvitePhotoDataUrl(null);
    setRegErr("");
    setWelcomeName("");
  };

  const hydrateInviteDraft = (d: InviteFlowDraftV1) => {
    setInviteStep(d.inviteStep);
    setIfEmail(d.ifEmail);
    setIfToken(d.ifToken);
    setIfPhoto(d.ifPhoto);
    setIfFirst(d.ifFirst);
    setIfLast(d.ifLast);
    setRegFirst(d.regFirst);
    setRegLast(d.regLast);
    setRegPw(d.regPw);
    setWelcomeName(d.welcomeName);
    setInvitePhotoDataUrl(d.invitePhotoDataUrl);
    setRegPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return d.invitePhotoDataUrl;
    });
    setRegPhoto(null);
    setIfLookErr("");
    setIfChallErr("");
    setRegErr("");
  };

  const cancelInviteFlow = () => {
    clearInviteDraftStorage();
    resetInviteFlowState();
    setModal(null);
  };

  /** Clear draft and restart invite steps while keeping the modal open. */
  const startOverInviteInsideModal = () => {
    clearInviteDraftStorage();
    resetInviteFlowState();
    setInviteStep("email");
  };

  const startOverInviteFromBanner = () => {
    clearInviteDraftStorage();
    resetInviteFlowState();
    setModal(null);
  };

  const continueInviteFromDraft = () => {
    const d = readInviteDraft();
    if (!d) return;
    hydrateInviteDraft(d);
    setModal("invite-flow");
  };

  // -- helpers --
  const openSignIn = () => { setSiErr(""); setModal("sign-in"); };
  const openJoin   = (step: JoinStep = "invite") => { setWErr(""); setJoinStep(step); setModal("join"); };
  const openInvite = () => {
    setIfLookErr("");
    const existing = readInviteDraft();
    if (existing) hydrateInviteDraft(existing);
    else {
      resetInviteFlowState();
      setInviteStep("email");
    }
    setModal("invite-flow");
  };
  const openSendInviteModal = () => { setModal("send-invite"); };
  const close      = () => { setModal(null); setSiErr(""); setWErr(""); setIfChallErr(""); setRegErr(""); };
  const goWaitlist = () => {
    const savedEmail = ifEmail;
    clearInviteDraftStorage();
    resetInviteFlowState();
    if (savedEmail && !wEmail) setWEmail(savedEmail);
    setModal("join");
    setJoinStep("waitlist");
  };

  useEffect(() => {
    if (!modal) return;
    if (modal === "invite-flow") return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal]);

  useEffect(() => {
    if (modal !== "invite-flow") return;
    writeInviteDraft({
      v: 1,
      inviteStep,
      ifEmail,
      ifToken,
      ifPhoto,
      ifFirst,
      ifLast,
      regFirst,
      regLast,
      regPw,
      invitePhotoDataUrl,
      welcomeName,
    });
  }, [
    modal,
    inviteStep,
    ifEmail,
    ifToken,
    ifPhoto,
    ifFirst,
    ifLast,
    regFirst,
    regLast,
    regPw,
    invitePhotoDataUrl,
    welcomeName,
  ]);

  const overlay = (e: MouseEvent<HTMLDivElement>) => {
    if (modal === "invite-flow") return;
    if (e.target === e.currentTarget) close();
  };

  const inputStyle: React.CSSProperties = {
    height: "46px", 
    border: `1.5px solid ${colors.border.default}`, 
    borderRadius: radii.md,
    padding: "0 14px", 
    fontSize: typography.fontSize.base, 
    outline: "none",
    width: "100%", 
    boxSizing: "border-box",
    transition: `border-color ${transitions.fast}`,
  };

  // -- handlers --
  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSiLoad(true);
    setSiErr("");
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? siEmail).trim();
    const password = String(fd.get("password") ?? siPw);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const ct = res.headers.get("content-type") ?? "";
      const data = ct.includes("application/json")
        ? await res.json()
        : { error: "Unexpected server response." };
      if (!res.ok) {
        setSiErr(data.error ?? "Login failed");
        return;
      }
      const dest =
        data.user?.role === "founder" || data.user?.role === "admin"
          ? "/admin"
          : "/dashboard";
      window.location.assign(dest);
    } catch {
      setSiErr("Something went wrong. Please try again.");
    } finally {
      setSiLoad(false);
    }
  };

  const handleWaitlist = async (e: FormEvent) => {
    e.preventDefault(); setWLoad(true); setWErr("");
    try {
      const res  = await fetch("/api/waitlist", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ firstName:wFirst, lastName:wLast, email:wEmail, phone:wPhone }) });
      const data = await res.json();
      if (!res.ok) { setWErr(data.error ?? "Unable to save your spot"); return; }
      setJoinStep("success");
    } catch { setWErr("Something went wrong."); }
    finally { setWLoad(false); }
  };

  // Step 1 - look up invite by email
  const handleLookup = async (e: FormEvent) => {
    e.preventDefault(); setIfLookup(true); setIfLookErr("");
    try {
      const res  = await fetch(`/api/invite/lookup?email=${encodeURIComponent(ifEmail)}`);
      const data = await res.json();
      if (!data.found) {
        setIfLookErr("No pending invite found for that email. Check the address or request one.");
        return;
      }
      setIfToken(data.token);
      setIfPhoto(data.senderPhotoUrl ?? null);
      setIfFirst(""); setIfLast(""); setIfChallErr("");
      if (data.status === "ACCEPTED") {
        setRegFirst(""); setRegLast(""); setRegPw(""); setRegPhoto(null); setInvitePhotoDataUrl(null);
        setRegPreview((prev) => { if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev); return null; });
        setRegErr("");
        setInviteStep("register");
      } else {
        setInviteStep("challenge");
      }
    } catch { setIfLookErr("Something went wrong. Please try again."); }
    finally { setIfLookup(false); }
  };

  // Step 2 - identity challenge
  const handleChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (!ifFirst.trim()) { setIfChallErr("First name is required."); return; }
    if (!ifLast.trim())  { setIfChallErr("Last name is required."); return; }
    setIfChallLoad(true); setIfChallErr("");
    try {
      const guessedName = `${ifFirst.trim()} ${ifLast.trim()}`;
      const res  = await fetch(`/api/invite/${ifToken}`, {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ guessedName }),
      });
      const data = await res.json();
      if (data.success) {
        setRegFirst(""); setRegLast(""); setRegPw(""); setRegPhoto(null); setInvitePhotoDataUrl(null);
        setRegPreview((prev) => { if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev); return null; });
        setRegErr("");
        setInviteStep("register");
      } else if (data.reason === "wrong_name" && data.attemptsLeft > 0) {
        setIfChallErr(data.message ?? `That doesn't match. ${data.attemptsLeft} attempts remaining.`);
      } else {
        goWaitlist();
      }
    } catch { setIfChallErr("Something went wrong. Please try again."); }
    finally { setIfChallLoad(false); }
  };

  // Step 3 - quick registration
  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();

    let uploadPhoto = regPhoto;
    if (!uploadPhoto && invitePhotoDataUrl) {
      try {
        uploadPhoto = await dataUrlToFile(invitePhotoDataUrl, "profile.jpg");
        setRegPhoto(uploadPhoto);
      } catch {
        setRegErr("Could not restore your photo — please add your selfie again.");
        return;
      }
    }
    if (!uploadPhoto) {
      setRegErr("A photo is required — please add a selfie so your family can recognise you.");
      return;
    }

    setRegLoad(true); setRegErr("");
    try {
      const res  = await fetch("/api/auth/register", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ firstName:regFirst, lastName:regLast, email:ifEmail, password:regPw, inviteToken:ifToken }),
      });
      const data = await res.json();
      if (!res.ok) { setRegErr(data.error ?? "Registration failed"); return; }

      const fd = new FormData();
      fd.append("photo", uploadPhoto);
      await fetch("/api/profile/photo", { method:"POST", body:fd }).catch(() => null);

      clearInviteDraftStorage();
      setWelcomeName(regFirst);
      setInviteStep("welcome");
    } catch { setRegErr("Something went wrong. Please try again."); }
    finally { setRegLoad(false); }
  };

  const handleRegPhoto = (file: File) => {
    setRegPhoto(file);
    setRegPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    const reader = new FileReader();
    reader.onload = () => setInvitePhotoDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  // -- render --
  return (
    <main style={{ minHeight:"100vh", background:colors.surface.page }}>
      <style>{`
        .home-btn { transition: transform ${transitions.normal}, box-shadow ${transitions.normal}, background ${transitions.normal}; }
        .home-btn:hover { transform: translateY(-2px); }
        .home-btn:active { transform: translateY(0); }
        .feat-card { transition: transform ${transitions.normal}, box-shadow ${transitions.normal}; }
        .feat-card:hover { transform: translateY(-4px); box-shadow: ${shadows.lg} !important; }
        @media(max-width:768px) {
          .hero-h { font-size: 36px !important; letter-spacing: -1.5px !important; }
          .hero-sub { font-size: 15px !important; max-width: 90% !important; }
          .hero-actions { flex-direction: column !important; }
          .features-grid { grid-template-columns: 1fr !important; }
          .steps-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
          .modal-card { position: fixed !important; inset: 0 !important; border-radius: 0 !important; padding: 24px !important; overflow-y: auto !important; }
          .join-grid, .wl-grid { grid-template-columns: 1fr !important; }
        }
        @media(max-width:480px) {
          .hero-h { font-size: 28px !important; }
          .hero-tagline { font-size: 11px !important; padding: 10px 16px !important; }
        }
      `}</style>

      {/* -- HERO -- Clean, focused */}
      <section
        style={{
          position: "relative",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          background: `linear-gradient(135deg, ${colors.brand.violet[50]} 0%, #fdf4ff 50%, ${colors.brand.fuchsia[500]}08 100%)`,
        }}
      >
        {/* Nav */}
        <nav style={{ 
          display: "flex", 
          alignItems: "center", 
          justifyContent: "space-between", 
          padding: "20px 24px",
          maxWidth: "1200px",
          width: "100%",
          margin: "0 auto",
          boxSizing: "border-box",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ 
              width: 40, 
              height: 40, 
              borderRadius: radii.lg, 
              overflow: "hidden", 
              border: `1px solid ${colors.border.default}`,
              boxShadow: shadows.sm,
            }}>
              <img src="/images/amihuman-logo.png" alt="AMIHUMAN.NET" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <span style={{ fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.black, letterSpacing: typography.letterSpacing.tight, color: colors.text.primary }}>
              AMIHUMAN.NET
            </span>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button 
              onClick={() => setFaqOpen(true)} 
              className="home-btn"
              style={{ 
                border: `1px solid ${colors.border.default}`, 
                borderRadius: radii.full, 
                background: colors.surface.card, 
                color: colors.text.secondary, 
                fontSize: typography.fontSize.sm, 
                fontWeight: typography.fontWeight.semibold, 
                padding: "8px 18px", 
                cursor: "pointer",
              }}
            >
              FAQ
            </button>
            <button 
              onClick={() => setContactOpen(true)} 
              className="home-btn"
              style={{ 
                border: `1px solid ${colors.brand.violet[200]}`, 
                borderRadius: radii.full, 
                background: colors.surface.card, 
                color: colors.brand.violet[700], 
                fontSize: typography.fontSize.sm, 
                fontWeight: typography.fontWeight.semibold, 
                padding: "8px 18px", 
                cursor: "pointer",
              }}
            >
              Contact
            </button>
          </div>
        </nav>

        {/* Hero Content */}
        <div style={{ 
          flex: 1, 
          display: "flex", 
          flexDirection: "column", 
          alignItems: "center", 
          justifyContent: "center", 
          textAlign: "center", 
          padding: "0 24px 80px",
          maxWidth: "800px",
          margin: "0 auto",
        }}>
          {/* Resume invite banner */}
          {inviteResumeVisible && (
            <div
              role="region"
              aria-label="Invite in progress"
              style={{
                width: "100%",
                maxWidth: 480,
                marginBottom: 24,
                padding: "16px 20px",
                borderRadius: radii.xl,
                background: colors.surface.card,
                border: `1px solid ${colors.brand.violet[200]}`,
                boxShadow: shadows.md,
              }}
            >
              <p style={{ margin: "0 0 12px", fontWeight: typography.fontWeight.bold, fontSize: typography.fontSize.sm, color: colors.text.primary }}>
                Your invite is in progress
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
                <button
                  type="button"
                  onClick={continueInviteFromDraft}
                  className="home-btn"
                  style={{
                    padding: "10px 20px",
                    borderRadius: radii.md,
                    border: "none",
                    background: gradients.brand,
                    color: colors.text.inverse,
                    fontWeight: typography.fontWeight.bold,
                    fontSize: typography.fontSize.sm,
                    cursor: "pointer",
                  }}
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={startOverInviteFromBanner}
                  className="home-btn"
                  style={{
                    padding: "10px 20px",
                    borderRadius: radii.md,
                    border: `1px solid ${colors.border.default}`,
                    background: colors.surface.muted,
                    color: colors.text.secondary,
                    fontWeight: typography.fontWeight.semibold,
                    fontSize: typography.fontSize.sm,
                    cursor: "pointer",
                  }}
                >
                  Start Over
                </button>
              </div>
            </div>
          )}

          {/* Tagline badge */}
          <div 
            className="hero-tagline"
            style={{ 
              display: "flex", 
              flexDirection: "column",
              alignItems: "center", 
              gap: "8px",
              marginBottom: "28px", 
            }}
          >
            <div
              style={{ 
                display: "inline-flex", 
                alignItems: "center", 
                gap: "8px",
                padding: "12px 24px", 
                borderRadius: radii.full, 
                background: colors.surface.card, 
                border: `1px solid ${colors.brand.violet[200]}`, 
                fontSize: typography.fontSize.xs, 
                fontWeight: typography.fontWeight.bold, 
                letterSpacing: typography.letterSpacing.wider, 
                boxShadow: shadows.sm, 
                textTransform: "uppercase", 
                color: colors.brand.violet[700],
              }}
            >
              <Shield style={{ width: 14, height: 14 }} />
              Human Multi-Sig · Invitation Only · Private
            </div>
            <div
              style={{
                fontSize: typography.fontSize.xs,
                fontWeight: typography.fontWeight.medium,
                color: colors.text.tertiary,
                letterSpacing: typography.letterSpacing.wide,
              }}
            >
              No ads · No bots · No data mining · Ever.
            </div>
          </div>

          {/* Main headline */}
          <h1 
            className="hero-h" 
            style={{ 
              fontSize: "52px", 
              fontWeight: typography.fontWeight.black, 
              lineHeight: typography.lineHeight.tight, 
              letterSpacing: "-2px", 
              margin: "0 0 20px", 
              color: colors.text.primary,
            }}
          >
            Crypto solved trust for money.<br />
            <span style={{ background: gradients.brand, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              We solve trust for people.
            </span>
          </h1>

          <p 
            className="hero-sub"
            style={{ 
              fontSize: typography.fontSize.lg, 
              lineHeight: typography.lineHeight.relaxed, 
              color: colors.text.secondary, 
              maxWidth: "540px", 
              margin: "0 0 40px",
            }}
          >
            Human multi-sig: you're verified when the people who actually know you vouch for you, 
            in small trust units of three, growing layer by layer. No math problem. No bot. Just humans.
          </p>

          {/* CTA buttons */}
          <div 
            className="hero-actions"
            style={{ 
              display: "flex", 
              gap: "12px", 
              flexWrap: "wrap", 
              justifyContent: "center",
            }}
          >
            {HERO_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  className="home-btn"
                  onClick={() => {
                    if (action.id === "sign-in") openSignIn();
                    else if (action.id === "invite") openInvite();
                    else openJoin("waitlist");
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "14px 24px",
                    borderRadius: radii.lg,
                    border: action.primary ? "none" : `1px solid ${colors.border.default}`,
                    background: action.primary ? gradients.brand : colors.surface.card,
                    color: action.primary ? colors.text.inverse : colors.text.primary,
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                    cursor: "pointer",
                    boxShadow: action.primary ? shadows.brand : shadows.sm,
                  }}
                >
                  <Icon style={{ width: 18, height: 18 }} />
                  <span>{action.label}</span>
                </button>
              );
            })}
          </div>

          {/* Member path link */}
          <p style={{ 
            marginTop: "20px", 
            fontSize: typography.fontSize.sm, 
            color: colors.text.tertiary,
          }}>
            Already a member?{" "}
            <button 
              type="button"
              onClick={openSendInviteModal}
              style={{ 
                background: "none", 
                border: "none", 
                color: colors.brand.violet[700], 
                fontWeight: typography.fontWeight.semibold, 
                cursor: "pointer",
                textDecoration: "underline",
                textUnderlineOffset: "2px",
              }}
            >
              Send an invite
            </button>
          </p>
        </div>
      </section>

      <FaqModal open={faqOpen} onClose={() => setFaqOpen(false)} />
      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />

      {/* -- WHY NOW -- */}
      <section style={{ background: colors.surface.card, padding: "96px 24px" }}>
        <div style={{ maxWidth: "960px", margin: "0 auto", textAlign: "center" }}>
          <div style={{ 
            fontSize: typography.fontSize.xs, 
            fontWeight: typography.fontWeight.bold, 
            letterSpacing: typography.letterSpacing.widest, 
            color: colors.brand.fuchsia[600], 
            marginBottom: "12px",
            textTransform: "uppercase",
          }}>
            Why Now
          </div>
          <h2 style={{ 
            fontSize: typography.fontSize["4xl"], 
            fontWeight: typography.fontWeight.extrabold, 
            color: colors.text.primary, 
            letterSpacing: typography.letterSpacing.tight, 
            margin: "0 0 20px",
            lineHeight: typography.lineHeight.snug,
          }}>
            Every digital system runs on trust.<br />Trust is the thing that breaks.
          </h2>
          <p style={{
            fontSize: typography.fontSize.base,
            lineHeight: typography.lineHeight.relaxed,
            color: colors.text.secondary,
            maxWidth: "640px",
            margin: "0 auto 56px",
          }}>
            Crypto multi-sig requires several signers to approve a transaction — "the future of distributed trust." 
            But it secures money, not identity. It can't prove a human is behind the wallet.
          </p>
          <div className="features-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px", textAlign: "left" }}>
            {[
              { 
                title: "Human multi-sig", 
                body: "Trust units are triads — three people who each know and vouch for the other two. Your verification grows layer by layer as you build connected trust units.", 
                accent: colors.brand.violet[700], 
                bg: colors.brand.violet[50], 
                border: colors.brand.violet[200],
              },
              { 
                title: "Math-independent trust", 
                body: "RSA and public-key encryption rest on math assumed to be hard. Quantum and complexity breakthroughs threaten those assumptions. Trust vouched by humans doesn't depend on any math problem staying unsolved.", 
                accent: colors.brand.fuchsia[600], 
                bg: "#fdf4ff", 
                border: colors.brand.fuchsia[500] + "30",
              },
              { 
                title: "Invitation only", 
                body: "Every member is personally vouched for by someone already in the network. No anonymous sign-ups. No bots. No strangers.", 
                accent: colors.semantic.warning.main, 
                bg: colors.semantic.warning.light, 
                border: "#fed7aa",
              },
            ].map(({ title, body, accent, bg, border }) => (
              <div 
                key={title} 
                className="feat-card" 
                style={{ 
                  background: bg, 
                  border: `1px solid ${border}`, 
                  borderRadius: radii.xl, 
                  padding: "28px", 
                  boxShadow: shadows.sm,
                }}
              >
                <div style={{ 
                  width: 10, 
                  height: 10, 
                  borderRadius: radii.full, 
                  background: accent, 
                  marginBottom: "20px", 
                  boxShadow: `0 0 12px ${accent}60`,
                }} />
                <h3 style={{ 
                  fontSize: typography.fontSize.lg, 
                  fontWeight: typography.fontWeight.extrabold, 
                  color: colors.text.primary, 
                  margin: "0 0 10px",
                }}>
                  {title}
                </h3>
                <p style={{ 
                  fontSize: typography.fontSize.sm, 
                  lineHeight: typography.lineHeight.relaxed, 
                  color: colors.text.tertiary, 
                  margin: 0,
                }}>
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* -- HOW IT WORKS -- */}
      <section style={{ background: colors.surface.page, padding: "96px 24px 80px" }}>
        <div style={{ maxWidth: "900px", margin: "0 auto", textAlign: "center" }}>
          <div style={{ 
            fontSize: typography.fontSize.xs, 
            fontWeight: typography.fontWeight.bold, 
            letterSpacing: typography.letterSpacing.widest, 
            color: colors.brand.fuchsia[600], 
            marginBottom: "12px",
            textTransform: "uppercase",
          }}>
            How it works
          </div>
          <h2 style={{ 
            fontSize: typography.fontSize["4xl"], 
            fontWeight: typography.fontWeight.extrabold, 
            color: colors.text.primary, 
            letterSpacing: typography.letterSpacing.tight, 
            margin: "0 0 56px",
          }}>
            Three steps to verified human.
          </h2>
          <div className="steps-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "48px" }}>
            {[
              { n: 1, title: "Get invited", body: "Receive a personal invite from someone already in the network. Each invite is a vouch.", color: colors.brand.violet[700] },
              { n: 2, title: "Pass the identity gate", body: "Prove you know who invited you. Photo-based challenge, three attempts. Bots can't pass.", color: colors.brand.fuchsia[600] },
              { n: 3, title: "Build trust units", body: "Form triads with people who know you. Reach 10 trust units to become fully verified — 'Doxed'.", color: colors.semantic.warning.main },
            ].map(({ n, title, body, color }) => (
              <div key={n}>
                <div style={{ 
                  width: 56, 
                  height: 56, 
                  borderRadius: radii.full, 
                  background: `linear-gradient(135deg, ${color}ee, ${color}99)`, 
                  color: colors.text.inverse, 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  fontSize: typography.fontSize["2xl"], 
                  fontWeight: typography.fontWeight.black, 
                  margin: "0 auto 20px", 
                  boxShadow: `0 8px 24px ${color}40`,
                }}>
                  {n}
                </div>
                <h3 style={{ 
                  fontSize: typography.fontSize.lg, 
                  fontWeight: typography.fontWeight.extrabold, 
                  color: colors.text.primary, 
                  margin: "0 0 8px",
                }}>
                  {title}
                </h3>
                <p style={{ 
                  fontSize: typography.fontSize.sm, 
                  lineHeight: typography.lineHeight.relaxed, 
                  color: colors.text.tertiary, 
                  margin: 0,
                }}>
                  {body}
                </p>
              </div>
            ))}
          </div>

          {/* CTA banner */}
          <div style={{ 
            marginTop: "72px", 
            padding: "48px 36px", 
            borderRadius: radii["2xl"], 
            background: gradients.hero, 
            boxShadow: shadows.brandStrong,
          }}>
            <h2 style={{ 
              fontSize: typography.fontSize["3xl"], 
              fontWeight: typography.fontWeight.black, 
              color: colors.text.inverse, 
              letterSpacing: typography.letterSpacing.tight, 
              margin: "0 0 8px",
            }}>
              Ready to be verified?
            </h2>
            <p style={{ 
              fontSize: typography.fontSize.base, 
              color: "rgba(255,255,255,0.75)", 
              margin: "0 0 28px",
            }}>
              It starts with one human who knows you.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <button 
                onClick={openSignIn} 
                className="home-btn"
                style={{ 
                  padding: "14px 28px", 
                  border: "1px solid rgba(255,255,255,0.3)", 
                  borderRadius: radii.full, 
                  background: "rgba(255,255,255,0.15)", 
                  color: colors.text.inverse, 
                  fontSize: typography.fontSize.base, 
                  fontWeight: typography.fontWeight.semibold, 
                  cursor: "pointer", 
                  backdropFilter: "blur(8px)",
                }}
              >
                Sign In
              </button>
              <button 
                onClick={() => openJoin("waitlist")} 
                className="home-btn"
                style={{ 
                  padding: "14px 28px", 
                  border: "none", 
                  borderRadius: radii.full, 
                  background: colors.surface.card, 
                  color: colors.brand.violet[700], 
                  fontSize: typography.fontSize.base, 
                  fontWeight: typography.fontWeight.bold, 
                  cursor: "pointer", 
                  boxShadow: shadows.lg,
                }}
              >
                Get an Invite →
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer style={{ 
          textAlign: "center", 
          fontSize: typography.fontSize.xs, 
          color: colors.text.muted, 
          marginTop: "64px",
        }}>
          © 2026 AMIHUMAN.NET · Human multi-sig identity · No ads · No data sold · Ever.
        </footer>
      </section>

      {/* MODAL: Sign In */}
      {modal === "sign-in" && (
        <HomeModalShell onBackdrop={overlay} ariaLabelledBy="home-sign-in-title">
            <div style={{ textAlign:"center", marginBottom:"28px" }}>
              <div style={{ width:52, height:52, borderRadius:radii.xl, background:gradients.brand, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 14px" }}>
                <Shield style={{ width:26, height:26, color:colors.text.inverse }} />
              </div>
              <h2 id="home-sign-in-title" style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 5px" }}>Welcome back</h2>
              <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:0 }}>Sign in to your network</p>
            </div>
            {siError && <div style={{ background:colors.semantic.error.light, borderLeft:`4px solid ${colors.semantic.error.main}`, color:colors.semantic.error.dark, padding:"11px 14px", borderRadius:radii.md, fontSize:typography.fontSize.sm, marginBottom:"16px" }}>{siError}</div>}
            <form onSubmit={handleLogin} style={{ display:"flex", flexDirection:"column", gap:"14px" }}>
              <label style={{ display:"flex", flexDirection:"column", gap:"6px", fontSize:typography.fontSize.sm, fontWeight:typography.fontWeight.bold, color:colors.text.secondary }}>
                Email
                <input name="email" type="email" value={siEmail} onChange={e=>setSiEmail(e.target.value)} required autoFocus autoComplete="email" placeholder="jane@example.com" style={inputStyle} />
              </label>
              <label style={{ display:"flex", flexDirection:"column", gap:"6px", fontSize:typography.fontSize.sm, fontWeight:typography.fontWeight.bold, color:colors.text.secondary }}>
                <span style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:"8px" }}>
                  <span>Password</span>
                  <Link
                    href={siEmail.trim() ? `/login?forgot=1&email=${encodeURIComponent(siEmail.trim())}` : "/login?forgot=1"}
                    style={{ fontSize:typography.fontSize.xs, fontWeight:typography.fontWeight.semibold, color:colors.brand.fuchsia[600], textDecoration:"none" }}
                  >
                    Forgot password?
                  </Link>
                </span>
                <div style={{ position:"relative" }}>
                  <input name="password" type={showPw?"text":"password"} value={siPw} onChange={e=>setSiPw(e.target.value)} required autoComplete="current-password" placeholder="Your password" style={inputStyle} />
                  <button type="button" onClick={()=>setShowPw(v=>!v)} style={{ position:"absolute", right:"12px", top:"50%", transform:"translateY(-50%)", border:"none", background:"transparent", color:colors.text.muted, cursor:"pointer", display:"flex" }}>
                    {showPw ? <EyeOff style={{width:18,height:18}}/> : <Eye style={{width:18,height:18}}/>}
                  </button>
                </div>
              </label>
              <button type="submit" disabled={siLoading} style={{ height:"48px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", opacity:siLoading?0.75:1, boxShadow:shadows.brand }}>
                {siLoading ? "Signing in…" : "Sign In →"}
              </button>
            </form>
            <p style={{ textAlign:"center", fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:"20px 0 0" }}>
              Need an invite?{" "}
              <button type="button" onClick={()=>openJoin("waitlist")} style={{ border:"none", background:"transparent", padding:0, color:colors.brand.fuchsia[600], fontWeight:typography.fontWeight.bold, cursor:"pointer" }}>Join the waitlist</button>
            </p>
            <p style={{ textAlign:"center", fontSize:typography.fontSize.sm, color:colors.text.muted, margin:"14px 0 0" }}>
              Trouble?{" "}
              <Link href="/login" style={{ color:colors.brand.violet[700], fontWeight:typography.fontWeight.semibold, textDecoration:"none" }}>Use the full sign-in page</Link>
            </p>
        </HomeModalShell>
      )}

      {/* MODAL: Join / Waitlist */}
      {modal === "join" && (
        <HomeModalShell maxWidth="540px" onBackdrop={overlay}>
            {joinStep === "invite" && (
              <>
                <div style={{ textAlign:"center", marginBottom:"26px" }}>
                  <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 8px" }}>Do you have an invite?</h2>
                  <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, lineHeight:typography.lineHeight.relaxed, margin:0 }}>AMIHUMAN is invite-only — every member is personally vouched for.</p>
                </div>
                <div className="join-grid" style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"14px" }}>
                  <button onClick={openInvite} style={{ textAlign:"left", background:colors.brand.violet[50], border:`2px solid ${colors.brand.violet[200]}`, borderRadius:radii.xl, padding:"22px", cursor:"pointer" }}>
                    <div style={{ width:36, height:36, borderRadius:radii.full, background:gradients.brand, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:"12px" }}>
                      <Check style={{ width:18, height:18, color:colors.text.inverse }} />
                    </div>
                    <h3 style={{ fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, color:colors.text.primary, margin:"0 0 6px" }}>Yes — use my invite</h3>
                    <p style={{ fontSize:typography.fontSize.sm, lineHeight:typography.lineHeight.normal, color:colors.text.tertiary, margin:0 }}>Verify your identity and create your account.</p>
                  </button>
                  <button onClick={()=>setJoinStep("waitlist")} style={{ textAlign:"left", background:"#fdf4ff", border:`2px solid ${colors.brand.fuchsia[500]}30`, borderRadius:radii.xl, padding:"22px", cursor:"pointer" }}>
                    <div style={{ width:36, height:36, borderRadius:radii.full, background:`linear-gradient(135deg, ${colors.brand.fuchsia[600]}, #e11d48)`, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:"12px", fontWeight:typography.fontWeight.extrabold, color:colors.text.inverse, fontSize:typography.fontSize.xl }}>?</div>
                    <h3 style={{ fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, color:colors.text.primary, margin:"0 0 6px" }}>Not yet — need one</h3>
                    <p style={{ fontSize:typography.fontSize.sm, lineHeight:typography.lineHeight.normal, color:colors.text.tertiary, margin:0 }}>Join the waitlist — we'll reach out when someone invites you.</p>
                  </button>
                </div>
              </>
            )}

            {joinStep === "waitlist" && (
              <>
                <button onClick={()=>setJoinStep("invite")} style={{ border:"none", background:"transparent", color:colors.text.tertiary, fontSize:typography.fontSize.sm, fontWeight:typography.fontWeight.bold, cursor:"pointer", padding:0, marginBottom:"18px" }}>← Back</button>
                <div style={{ textAlign:"center", marginBottom:"22px" }}>
                  <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 8px" }}>Request an Invite</h2>
                  <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, lineHeight:typography.lineHeight.relaxed, margin:0 }}>We'll reach out the moment someone invites you.</p>
                </div>
                {wErr && <div style={{ background:colors.semantic.error.light, borderLeft:`4px solid ${colors.semantic.error.main}`, color:colors.semantic.error.dark, padding:"11px 14px", borderRadius:radii.md, fontSize:typography.fontSize.sm, marginBottom:"16px" }}>{wErr}</div>}
                <form onSubmit={handleWaitlist} style={{ display:"flex", flexDirection:"column", gap:"12px" }}>
                  <div className="wl-grid" style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"12px" }}>
                    <input value={wFirst} onChange={e=>setWFirst(e.target.value)} required placeholder="First Name" style={inputStyle} />
                    <input value={wLast}  onChange={e=>setWLast(e.target.value)}  required placeholder="Last Name"  style={inputStyle} />
                  </div>
                  <input type="email" value={wEmail} onChange={e=>setWEmail(e.target.value)} required placeholder="Email address" style={inputStyle} />
                  <input type="tel"   value={wPhone} onChange={e=>setWPhone(e.target.value)} placeholder="Phone (optional)" style={inputStyle} />
                  <button type="submit" disabled={wLoad} style={{ height:"48px", border:"none", borderRadius:radii.lg, background:`linear-gradient(135deg, ${colors.brand.fuchsia[600]}, #e11d48)`, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", opacity:wLoad?0.75:1, boxShadow:`0 8px 24px ${colors.brand.fuchsia[600]}40` }}>
                    {wLoad ? "Saving…" : "Save My Spot →"}
                  </button>
                </form>
              </>
            )}

            {joinStep === "success" && (
              <div style={{ textAlign:"center" }}>
                <div style={{ width:68, height:68, borderRadius:radii.full, background:gradients.brand, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 18px" }}>
                  <Check style={{ width:32, height:32, color:colors.text.inverse }} />
                </div>
                <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 8px" }}>You're on the list!</h2>
                <p style={{ fontSize:typography.fontSize.base, color:colors.text.tertiary, lineHeight:typography.lineHeight.relaxed, margin:"0 0 24px" }}>We'll contact you the moment your invite is ready.</p>
                <button onClick={close} style={{ height:"46px", padding:"0 28px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer" }}>Done</button>
              </div>
            )}
        </HomeModalShell>
      )}

      {/* MODAL: Send invite (member path → sign in) */}
      {modal === "send-invite" && (
        <HomeModalShell maxWidth="480px" onBackdrop={overlay}>
          <div style={{ textAlign:"center", marginBottom:"26px" }}>
            <div style={{ width:52, height:52, borderRadius:radii.xl, background:"linear-gradient(135deg, #0ea5e9, #6366f1)", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 14px" }}>
              <Send style={{ width:24, height:24, color:colors.text.inverse }} />
            </div>
            <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 8px" }}>Send an invite</h2>
            <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, lineHeight:typography.lineHeight.relaxed, margin:0 }}>
              Invite someone with a photo-based identity check. Sign in to send invites.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setSiErr(""); setModal("sign-in"); }}
            style={{ width:"100%", height:"48px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", boxShadow:shadows.brand, marginBottom:"12px" }}
          >
            Sign in to send invites →
          </button>
          <p style={{ textAlign:"center", fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:"0 0 14px" }}>
            Not a member?{" "}
            <button type="button" onClick={() => openJoin("waitlist")} style={{ border:"none", background:"transparent", padding:0, color:colors.brand.fuchsia[600], fontWeight:typography.fontWeight.bold, cursor:"pointer" }}>Request an invite</button>
          </p>
          <p style={{ textAlign:"center", fontSize:typography.fontSize.sm, color:colors.text.muted, margin:0 }}>
            Got an email invite?{" "}
            <button type="button" onClick={openInvite} style={{ border:"none", background:"transparent", padding:0, color:colors.brand.violet[700], fontWeight:typography.fontWeight.bold, cursor:"pointer" }}>Use my invite</button>
          </p>
        </HomeModalShell>
      )}

      {/* MODAL: Invite Flow */}
      {modal === "invite-flow" && (
        <HomeModalShell
          onBackdrop={() => { /* invite flow: close only via Cancel / success */ }}
          cardStyle={inviteStep !== "welcome" ? { minHeight:"min(85vh, 620px)" } : undefined}
        >
            {/* Step indicator */}
            {inviteStep !== "welcome" && (
              <div style={{ display:"flex", alignItems:"center", gap:"6px", marginBottom:"28px", justifyContent:"center" }}>
                {(["email","challenge","register"] as InviteStep[]).map((s, i) => (
                  <div key={s} style={{ display:"flex", alignItems:"center", gap:"6px" }}>
                    <div style={{ width:28, height:28, borderRadius:radii.full, display:"flex", alignItems:"center", justifyContent:"center", fontSize:typography.fontSize.xs, fontWeight:typography.fontWeight.extrabold,
                      background: inviteStep === s ? gradients.brand : (["email","challenge","register"].indexOf(inviteStep) > i ? colors.semantic.success.light : colors.neutral[100]),
                      color: inviteStep === s ? colors.text.inverse : (["email","challenge","register"].indexOf(inviteStep) > i ? colors.semantic.success.dark : colors.text.muted),
                    }}>{i + 1}</div>
                    {i < 2 && <div style={{ width:24, height:2, background: ["email","challenge","register"].indexOf(inviteStep) > i ? colors.brand.violet[700] : colors.neutral[200], borderRadius:"1px" }} />}
                  </div>
                ))}
              </div>
            )}

            {/* Step 1: Email */}
            {inviteStep === "email" && (
              <>
                <div style={{ textAlign:"center", marginBottom:"26px" }}>
                  <div style={{ width:52, height:52, borderRadius:radii.xl, background:gradients.brand, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 14px" }}>
                    <Mail style={{ width:24, height:24, color:colors.text.inverse }} />
                  </div>
                  <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 6px" }}>Enter your invite email</h2>
                  <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:0, lineHeight:typography.lineHeight.relaxed }}>Enter the email address your family member sent the invite to.</p>
                </div>
                {ifLookErr && <div style={{ background:colors.semantic.error.light, borderLeft:`4px solid ${colors.semantic.error.main}`, color:colors.semantic.error.main, padding:"11px 14px", borderRadius:radii.md, fontSize:typography.fontSize.sm, marginBottom:"16px" }}>{ifLookErr}</div>}
                <form onSubmit={handleLookup} style={{ display:"flex", flexDirection:"column", gap:"12px" }}>
                  <input type="email" value={ifEmail} onChange={e=>{ setIfEmail(e.target.value); setIfLookErr(""); }} required autoFocus placeholder="jane@example.com" style={inputStyle} />
                  <button type="submit" disabled={ifLookup} style={{ height:"48px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", opacity:ifLookup?0.75:1, boxShadow:shadows.brand }}>
                    {ifLookup ? "Checking…" : "Find My Invite →"}
                  </button>
                </form>
                <p style={{ textAlign:"center", fontSize:typography.fontSize.sm, color:colors.text.muted, marginTop:"16px" }}>
                  No invite?{" "}
                  <button onClick={goWaitlist} style={{ border:"none", background:"transparent", padding:0, color:colors.brand.fuchsia[600], fontWeight:typography.fontWeight.bold, cursor:"pointer" }}>Join the waitlist</button>
                </p>
              </>
            )}

            {/* Step 2: Identity Challenge */}
            {inviteStep === "challenge" && (
              <>
                <div style={{ textAlign:"center", marginBottom:"22px" }}>
                  <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 6px" }}>Who invited you?</h2>
                  <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:0, lineHeight:typography.lineHeight.relaxed }}>
                    Identify the person in this photo.<br />
                    <strong style={{ color:colors.semantic.error.main }}>You have three attempts.</strong>
                  </p>
                </div>

                {/* Sender photo */}
                <div style={{ display:"flex", justifyContent:"center", marginBottom:"22px" }}>
                  <div style={{ width:120, height:120, borderRadius:radii.full, overflow:"hidden", border:`4px solid ${colors.brand.violet[100]}`, background:gradients.brand, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:shadows.brand }}>
                    {ifPhoto
                      ? <img src={ifPhoto} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                      : <UserCheck style={{ width:48, height:48, color:colors.text.inverse }} />}
                  </div>
                </div>

                {ifChallErr && <div style={{ background:colors.semantic.error.light, borderLeft:`4px solid ${colors.semantic.error.main}`, color:colors.semantic.error.main, padding:"11px 14px", borderRadius:radii.md, fontSize:typography.fontSize.sm, marginBottom:"16px" }}>{ifChallErr}</div>}

                <form onSubmit={handleChallenge} style={{ display:"flex", flexDirection:"column", gap:"12px" }}>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"10px" }}>
                    <div>
                      <label style={{ fontSize:typography.fontSize.xs, fontWeight:typography.fontWeight.bold, color:colors.text.secondary, display:"block", marginBottom:"5px" }}>
                        First name <span style={{ color:colors.semantic.error.main }}>*</span>
                      </label>
                      <input
                        type="text" value={ifFirst} onChange={e=>{ setIfFirst(e.target.value); setIfChallErr(""); }}
                        required placeholder="e.g. Jane"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize:typography.fontSize.xs, fontWeight:typography.fontWeight.bold, color:colors.text.secondary, display:"block", marginBottom:"5px" }}>
                        Last name <span style={{ color:colors.semantic.error.main }}>*</span>
                      </label>
                      <input
                        type="text" value={ifLast} onChange={e=>{ setIfLast(e.target.value); setIfChallErr(""); }}
                        required placeholder="e.g. Smith"
                        style={inputStyle}
                      />
                    </div>
                  </div>
                  <div style={{ background:colors.semantic.warning.light, border:`1px solid #fed7aa`, borderRadius:radii.md, padding:"10px 12px", fontSize:typography.fontSize.sm, color:colors.semantic.warning.dark }}>
                    ⚠️ Three attempts total — if they run out, this invite expires.
                  </div>
                  <button type="submit" disabled={ifChallLoad} style={{ height:"48px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", opacity:ifChallLoad?0.75:1, boxShadow:shadows.brand }}>
                    {ifChallLoad ? "Verifying…" : "Confirm Identity →"}
                  </button>
                </form>
              </>
            )}

            {/* Step 3: Quick Register */}
            {inviteStep === "register" && (
              <>
                <div style={{ textAlign:"center", marginBottom:"22px" }}>
                  <div style={{ width:52, height:52, borderRadius:radii.xl, background:`linear-gradient(135deg, ${colors.semantic.success.main}, ${colors.semantic.success.dark})`, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 12px" }}>
                    <Check style={{ width:26, height:26, color:colors.text.inverse }} />
                  </div>
                  <h2 style={{ fontSize:typography.fontSize["2xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 6px" }}>Identity confirmed!</h2>
                  <p style={{ fontSize:typography.fontSize.sm, color:colors.text.tertiary, margin:0 }}>Create your account to join the network.</p>
                </div>
                {regErr && <div style={{ background:colors.semantic.error.light, borderLeft:`4px solid ${colors.semantic.error.main}`, color:colors.semantic.error.main, padding:"11px 14px", borderRadius:radii.md, fontSize:typography.fontSize.sm, marginBottom:"16px" }}>{regErr}</div>}
                <form onSubmit={handleRegister} style={{ display:"flex", flexDirection:"column", gap:"12px" }}>

                  {/* Photo — first, required */}
                  <div style={{textAlign:"center",marginBottom:"4px"}}>
                    <input
                      ref={regPhotoRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ position:"absolute", left:"-9999px", opacity:0, width:"1px", height:"1px" }}
                      onChange={e=>e.target.files?.[0] && handleRegPhoto(e.target.files[0])}
                    />
                    <div
                      onClick={()=>regPhotoRef.current?.click()}
                      style={{
                        width:"96px", height:"96px", borderRadius:radii.full, margin:"0 auto 10px",
                        overflow:"hidden", cursor:"pointer", flexShrink:0,
                        border: hasInviteRegPhoto ? `3px solid ${colors.brand.violet[700]}` : `3px dashed ${colors.brand.violet[300]}`,
                        background: hasInviteRegPhoto ? "transparent" : colors.brand.violet[50],
                        display:"flex", alignItems:"center", justifyContent:"center",
                      }}
                    >
                      {regPreview
                        ? <img src={regPreview} alt="Your photo" style={{width:"100%",height:"100%",objectFit:"cover"}} />
                        : <div style={{textAlign:"center",padding:"8px"}}>
                            <div style={{fontSize:"26px",marginBottom:"4px"}}>📸</div>
                            <div style={{fontSize:typography.fontSize.xs,fontWeight:typography.fontWeight.extrabold,color:colors.brand.violet[700],lineHeight:1.2}}>TAP TO<br/>ADD SELFIE</div>
                          </div>
                      }
                    </div>
                    <div style={{fontSize:typography.fontSize.xs,fontWeight:typography.fontWeight.bold,color: hasInviteRegPhoto ? colors.semantic.success.main : colors.semantic.error.main}}>
                      {hasInviteRegPhoto ? "✓ Photo added" : "* Required — add your selfie"}
                    </div>
                  </div>

                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"10px" }}>
                    <input type="text" value={regFirst} onChange={e=>setRegFirst(e.target.value)} required placeholder="First name" style={inputStyle} autoFocus />
                    <input type="text" value={regLast}  onChange={e=>setRegLast(e.target.value)}  required placeholder="Last name"  style={inputStyle} />
                  </div>
                  <input type="email" value={ifEmail} readOnly style={{ ...inputStyle, background:colors.neutral[50], color:colors.text.tertiary }} />
                  <div style={{ position:"relative" }}>
                    <input type={showRegPw?"text":"password"} value={regPw} onChange={e=>setRegPw(e.target.value)} required minLength={8} placeholder="Password (8+ characters)" style={inputStyle} />
                    <button type="button" onClick={()=>setShowRegPw(v=>!v)} style={{ position:"absolute", right:"12px", top:"50%", transform:"translateY(-50%)", border:"none", background:"transparent", color:colors.text.muted, cursor:"pointer", display:"flex" }}>
                      {showRegPw ? <EyeOff style={{width:18,height:18}}/> : <Eye style={{width:18,height:18}}/>}
                    </button>
                  </div>
                  <button type="submit" disabled={regLoad} style={{ height:"48px", border:"none", borderRadius:radii.lg, background: hasInviteRegPhoto ? gradients.brand : colors.neutral[300], color:colors.text.inverse, fontSize:typography.fontSize.base, fontWeight:typography.fontWeight.extrabold, cursor: hasInviteRegPhoto ? "pointer" : "not-allowed", opacity:regLoad?0.75:1, boxShadow: hasInviteRegPhoto ? shadows.brand : "none" }}>
                    {regLoad ? "Creating account…" : "Join AMIHUMAN →"}
                  </button>
                </form>
              </>
            )}

            {/* Step 4: Welcome */}
            {inviteStep === "welcome" && (
              <div style={{ textAlign:"center" }}>
                <div style={{ fontSize:"56px", marginBottom:"12px" }}>🎉</div>
                <h2 style={{ fontSize:typography.fontSize["3xl"], fontWeight:typography.fontWeight.black, color:colors.text.primary, margin:"0 0 10px" }}>
                  Welcome, {welcomeName}!
                </h2>
                <p style={{ fontSize:typography.fontSize.base, color:colors.text.tertiary, lineHeight:typography.lineHeight.relaxed, margin:"0 0 28px" }}>
                  You're officially part of the AMIHUMAN network. Your profile is ready — start building your trust unit.
                </p>
                <button
                  onClick={() => { clearInviteDraftStorage(); window.location.href = "/dashboard"; }}
                  style={{ height:"50px", padding:"0 32px", border:"none", borderRadius:radii.lg, background:gradients.brand, color:colors.text.inverse, fontSize:typography.fontSize.lg, fontWeight:typography.fontWeight.extrabold, cursor:"pointer", boxShadow:shadows.brandStrong }}
                >
                  Go to My Dashboard →
                </button>
              </div>
            )}

            {inviteStep !== "welcome" && (
              <div
                style={{
                  marginTop:      28,
                  paddingTop:     18,
                  borderTop:      "1px solid #f3f4f6",
                  display:        "flex",
                  flexWrap:       "wrap",
                  gap:            12,
                  justifyContent: "center",
                }}
              >
                <button
                  type="button"
                  onClick={cancelInviteFlow}
                  style={{
                    padding:      "8px 16px",
                    borderRadius: 10,
                    border:       "1px solid #e7e5e4",
                    background:   "#fff",
                    fontSize:     13,
                    fontWeight:   700,
                    color:        "#57534e",
                    cursor:       "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={startOverInviteInsideModal}
                  style={{
                    padding:      "8px 16px",
                    borderRadius: 10,
                    border:       "1px solid #fecaca",
                    background:   "#fef2f2",
                    fontSize:     13,
                    fontWeight:   700,
                    color:        "#b91c1c",
                    cursor:       "pointer",
                  }}
                >
                  Start Over
                </button>
              </div>
            )}
        </HomeModalShell>
      )}
    </main>
  );
}
