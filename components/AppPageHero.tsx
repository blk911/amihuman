"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pencil } from "lucide-react";
import { formatDisplayInitials, formatDisplayName } from "@/lib/user/display-name";

type HeroUser = {
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  role?: string;
};

const HERO_COPY: Array<{ match: (path: string) => boolean; title: string; subtitle: string; hidden?: true }> = [
  { match: (path) => path === "/aihsafe" || path.startsWith("/aihsafe/"), title: "", subtitle: "", hidden: true },
  { match: (path) => path === "/discovery" || path.startsWith("/discovery/"), title: "", subtitle: "", hidden: true },
  { match: (path) => path === "/msg-vault" || path.startsWith("/msg-vault/"), title: "Msg Vault", subtitle: "Private chats, threads, and notices" },
  { match: (path) => path === "/admin/discovery" || path.startsWith("/admin/discovery/"), title: "Discovery", subtitle: "Salon intelligence workspace", hidden: true },
  { match: (path) => path === "/admin/studios" || path.startsWith("/admin/studios/"), title: "AIH Studios", subtitle: "Legacy studio tooling", hidden: true },
  { match: (path) => path === "/admin/tools", title: "Tools & foundation", subtitle: "Scripts, services, and ops reference for admins" },
  { match: (path) => path === "/admin", title: "Admin", subtitle: "All My Gurls control center" },
  { match: (path) => path === "/dashboard", title: "Dashboard", subtitle: "Your network activity at a glance" },
  { match: (path) => path === "/family-vault/posts", title: "Open Feed", subtitle: "Posts from you and your family network" },
  { match: (path) => path === "/family-vault/private", title: "Private Feed", subtitle: "Trust Units, bonds, and private direct messages" },
  { match: (path) => path === "/family-vault/family-units", title: "Units", subtitle: "Bonds and trust units — jump into each conversation" },
  { match: (path) => path === "/profile", title: "My Posts", subtitle: "Your profile, photos, and timeline" },
  { match: (path) => path.startsWith("/profile/"), title: "Member Profile", subtitle: "View this family member's profile" },
  { match: (path) => path === "/tree" || path.startsWith("/tree/"), title: "My Network", subtitle: "People and trust circles in your tree" },
  { match: (path) => path === "/family-vault/family-units", title: "Units", subtitle: "Trust circles forming and sponsor bonds" },
  { match: (path) => path === "/invite", title: "Who Are You Inviting?", subtitle: "Invite someone you trust into your network" },
  { match: (path) => path === "/settings", title: "Settings", subtitle: "Manage your account and privacy preferences" },
];


export function AppPageHero({ user, coverUrl }: { user: HeroUser; coverUrl: string | null }) {
  const pathname = usePathname();
  const copy = HERO_COPY.find((item) => item.match(pathname)) ?? {
    title:    "All My Gurls",
    subtitle: "Private family network",
    hidden:   undefined as true | undefined,
  };

  if (copy.hidden) return null;

  /** Invite: shorter hero + less space below so compose cards sit closer to the header strip */
  const inviteCompact = pathname === "/invite";
  const heroMinH = inviteCompact ? "118px" : "150px";
  /** Tighter below hero so invite flow sits closer to the privacy bridge card */
  const heroMb = inviteCompact ? "8px" : "30px";
  const heroInnerPad = inviteCompact ? "20px 24px" : "28px 30px";

  return (
    <section
      className={`app-page-hero${inviteCompact ? " app-page-hero--invite" : ""}`}
      style={{
        position:"relative",
        minHeight: heroMinH,
        borderRadius:"24px",
        overflow:"hidden",
        marginBottom: heroMb,
        border:"1px solid rgba(255,255,255,0.55)",
        boxShadow:"0 18px 40px rgba(28,25,23,0.10)",
        background:coverUrl
          ? `linear-gradient(90deg,rgba(36,26,21,0.74),rgba(36,26,21,0.3)), url(${coverUrl}) center/cover`
          : "linear-gradient(135deg,var(--ink) 0%,#4A2A38 55%,var(--accent-strong) 100%)",
      }}
    >
      <div
        style={{
          position:"absolute",
          inset:0,
          background:"radial-gradient(circle at 84% 18%,rgba(201,161,92,0.4),transparent 28%), radial-gradient(circle at 10% 90%,rgba(194,68,122,0.32),transparent 34%)",
        }}
      />

      <div className="app-hero-inner" style={{position:"relative",zIndex:1,padding:heroInnerPad,display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:"20px",minHeight:heroMinH}}>
        <div>
          <p style={{fontSize:"11px",fontWeight:900,letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.72)",marginBottom:"8px"}}>
            All My Gurls
          </p>
          <h1 className="app-hero-title font-display" style={{fontSize:"32px",fontWeight:700,letterSpacing:"-0.3px",color:"white",margin:0,textShadow:"0 2px 18px rgba(0,0,0,0.22)"}}>
            {copy.title}
          </h1>
          <p className="app-hero-subtitle" style={{fontSize:"14px",color:"rgba(255,255,255,0.82)",marginTop:"6px",maxWidth:"520px"}}>
            {copy.subtitle}
          </p>
        </div>

        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"8px",flexShrink:0}}>
          {/* Avatar */}
          <div style={{position:"relative"}}>
            <div className="app-hero-avatar-wrap" style={{width:"70px",height:"70px",borderRadius:"50%",overflow:"hidden",background:"rgba(255,255,255,0.24)",border:"3px solid rgba(255,255,255,0.78)",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 10px 26px rgba(0,0,0,0.20)"}}>
              {user.photoUrl ? (
                <img src={user.photoUrl} alt={formatDisplayName(user)} style={{width:"100%",height:"100%",objectFit:"cover"}} />
              ) : (
                <span style={{color:"white",fontWeight:900,fontSize:"20px"}}>{formatDisplayInitials(user)}</span>
              )}
            </div>
            {/* Edit icon */}
            <Link href="/settings" title="Edit profile" style={{
              position:"absolute", bottom:0, right:0,
              width:"22px", height:"22px", borderRadius:"50%",
              background:"white", display:"flex", alignItems:"center", justifyContent:"center",
              boxShadow:"0 2px 8px rgba(0,0,0,0.25)", textDecoration:"none",
            }}>
              <Pencil style={{width:"11px",height:"11px",color:"var(--ink)"}} />
            </Link>
          </div>
          {/* Name */}
          <span className="app-hero-name" style={{fontSize:"12px",fontWeight:800,color:"white",textShadow:"0 1px 10px rgba(0,0,0,0.28)"}}>
            {formatDisplayName(user)}
          </span>
        </div>
      </div>
    </section>
  );
}

