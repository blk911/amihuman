"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Pencil } from "lucide-react";
import { formatAdminTopBarLabel, formatDisplayInitials, formatDisplayName } from "@/lib/user/display-name";
import { VerifiedHumanBadge } from "@/components/universe/VerifiedHumanBadge";

type HeroUser = {
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  role?: string;
};

const HERO_COPY: Array<{ match: (path: string) => boolean; title: string; subtitle: string }> = [
  { match: (path) => path === "/dashboard", title: "Dashboard", subtitle: "Your people, posts, and trust" },
  { match: (path) => path === "/invite", title: "Who Are You Inviting?", subtitle: "Invite someone you trust into your network" },
  { match: (path) => path === "/msg-vault" || path.startsWith("/msg-vault/"), title: "Msg Vault", subtitle: "Private chats, threads, and notices" },
  { match: (path) => path === "/tree" || path.startsWith("/tree/"), title: "My Network", subtitle: "People and trust circles in your tree" },
  { match: (path) => path === "/family-vault/posts", title: "Open Feed", subtitle: "Posts from you and your family network" },
  { match: (path) => path === "/family-vault/private", title: "Private Feed", subtitle: "Trust Units, bonds, and private direct messages" },
  { match: (path) => path === "/family-vault/family-units", title: "Units", subtitle: "Bonds and trust units — jump into each conversation" },
  { match: (path) => path === "/profile", title: "My Posts", subtitle: "Your profile, photos, and timeline" },
  { match: (path) => path.startsWith("/profile/"), title: "Member Profile", subtitle: "View this family member's profile" },
  { match: (path) => path === "/settings" || path.startsWith("/settings/"), title: "Settings", subtitle: "Manage your account and privacy preferences" },
  { match: (path) => path === "/aihsafe" || path.startsWith("/aihsafe/"), title: "Family Safe", subtitle: "Governed circles for family and trusted groups" },
  { match: (path) => path === "/discovery" || path.startsWith("/discovery/"), title: "Discovery", subtitle: "Explore studios and communities" },
  { match: (path) => path === "/studios" || path.startsWith("/studios/"), title: "AIH Studios", subtitle: "Trusted private spaces" },
  { match: (path) => path === "/admin/tools", title: "Tools & foundation", subtitle: "Scripts, services, and ops reference" },
  { match: (path) => path === "/admin/markets" || path.startsWith("/admin/markets/"), title: "Markets", subtitle: "Market intel" },
  { match: (path) => path === "/admin/action-items" || path.startsWith("/admin/action-items/"), title: "Action Items", subtitle: "Market intel follow-ups" },
  { match: (path) => path.startsWith("/admin/intelligence"), title: "Intelligence", subtitle: "Research and live signals" },
  { match: (path) => path === "/admin/studios" || path.startsWith("/admin/studios/"), title: "AIH Studios", subtitle: "Studio tooling" },
  { match: (path) => path === "/admin/discovery" || path.startsWith("/admin/discovery/"), title: "Discovery", subtitle: "Salon intelligence workspace" },
  { match: (path) => path.startsWith("/admin/members"), title: "Members", subtitle: "People on this network" },
  { match: (path) => path.startsWith("/admin/invites"), title: "Invites", subtitle: "Outreach and invite tools" },
  { match: (path) => path.startsWith("/admin/operators"), title: "Operators", subtitle: "Operator workspace" },
  { match: (path) => path.startsWith("/admin/social"), title: "Social", subtitle: "Social workspace" },
  { match: (path) => path.startsWith("/admin/service-catalog"), title: "Service catalog", subtitle: "Offers and presets" },
  { match: (path) => path.startsWith("/admin/products/"), title: "Products", subtitle: "Product workspace" },
  { match: (path) => path === "/admin", title: "Admin", subtitle: "Control center" },
];

function titleFromPath(pathname: string): { title: string; subtitle: string } {
  const known = HERO_COPY.find((item) => item.match(pathname));
  if (known) return known;
  const segment = pathname.split("/").filter(Boolean).pop() ?? "Home";
  const title = segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return { title, subtitle: "Private family network" };
}

export function AppPageHero({
  user,
  coverUrl,
  onOpenMenu,
  verified = false,
}: {
  user: HeroUser;
  coverUrl: string | null;
  onOpenMenu?: () => void;
  verified?: boolean;
}) {
  const pathname = usePathname();
  const copy = titleFromPath(pathname);
  const inviteCompact = pathname === "/invite";

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      /* still leave the app shell */
    }
    window.location.assign("/");
  };

  return (
    <section
      className={`app-page-hero app-member-strip${inviteCompact ? " app-page-hero--invite" : ""}`}
      style={{
        position: "relative",
        minHeight: 72,
        borderRadius: 16,
        overflow: "hidden",
        marginBottom: inviteCompact ? 8 : 16,
        border: "1px solid rgba(255,255,255,0.55)",
        boxShadow: "0 8px 20px rgba(28,25,23,0.08)",
        background: coverUrl
          ? `linear-gradient(90deg,rgba(15,23,42,0.82),rgba(15,23,42,0.55)), url(${coverUrl}) center/cover`
          : "linear-gradient(135deg,#1a1a2e 0%,#16213e 55%,#0f3460 100%)",
      }}
    >
      <div className="app-hero-inner" style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 72, padding: "10px 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
          {onOpenMenu ? (
            <button
              type="button"
              className="app-hero-menu inline-flex md:hidden shrink-0 items-center justify-center"
              onClick={onOpenMenu}
              aria-label="Open menu"
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                border: "1px solid rgba(255,255,255,0.35)",
                background: "transparent",
                color: "white",
                cursor: "pointer",
                padding: 0,
              }}
            >
              <Menu style={{ width: 18, height: 18 }} />
            </button>
          ) : null}
          <div style={{ minWidth: 0 }}>
            <h1 className="app-hero-title" style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.4px", color: "white", margin: 0, lineHeight: 1.15 }}>
              {copy.title}
            </h1>
            <p className="app-hero-subtitle" style={{ fontSize: 12, color: "rgba(255,255,255,0.82)", margin: "2px 0 0", lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {copy.subtitle}
            </p>
            {pathname === "/dashboard" ? (
              <Link
                href="/tree"
                style={{
                  display: "inline-flex",
                  marginTop: 8,
                  padding: "6px 14px",
                  borderRadius: 999,
                  background: "#f5d78e",
                  color: "#1c1917",
                  fontSize: 13,
                  fontWeight: 800,
                  textDecoration: "none",
                  boxShadow: "0 0 16px rgba(245,215,142,0.35)",
                }}
              >
                Connect
              </Link>
            ) : null}
          </div>
        </div>

        <div className="app-hero-account" style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <div style={{ position: "relative" }}>
            <div className="app-hero-avatar-wrap" style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", background: "rgba(255,255,255,0.24)", border: "2px solid rgba(255,255,255,0.8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {user.photoUrl ? (
                <img src={user.photoUrl} alt={formatDisplayName(user)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <span style={{ color: "white", fontWeight: 800, fontSize: 12 }}>{formatDisplayInitials(user)}</span>
              )}
            </div>
            <Link
              href="/settings"
              title="Edit profile"
              aria-label="Change profile photo"
              style={{
                position: "absolute",
                bottom: -2,
                right: -2,
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                textDecoration: "none",
              }}
            >
              <Pencil style={{ width: 9, height: 9, color: "#1c1917" }} />
            </Link>
          </div>
          <span className="app-hero-name" style={{ fontSize: 13, fontWeight: 700, color: "white", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {formatAdminTopBarLabel(user)}
            {verified ? <VerifiedHumanBadge /> : null}
          </span>
          <button
            type="button"
            onClick={() => void handleLogout()}
            style={{
              padding: "6px 10px",
              background: "transparent",
              border: "1px solid rgba(255,255,255,0.4)",
              borderRadius: 10,
              cursor: "pointer",
              color: "white",
              fontSize: 12,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            Log Out
          </button>
        </div>
      </div>
    </section>
  );
}
