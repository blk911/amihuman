"use client";

import type { User as PrismaUser } from "@prisma/client";
import { formatAdminTopBarLabel, formatDisplayInitials } from "@/lib/user/display-name";

interface Props {
  user: PrismaUser;
}

export function TopBarUser({ user }: Props) {
  const initials = `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
  const isAdmin = user.role === "founder" || user.role === "admin";

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      /* still leave the app shell */
    }
    window.location.assign("/");
  };

  return (
    <div style={{ display:"flex", alignItems:"center", width:"100%" }}>
      {/* ── Left: avatar + name ── */}
      <div style={{ display:"flex", alignItems:"center", gap:"12px" }}>
        <div style={{
          width:"36px", height:"36px", borderRadius:"50%",
          overflow:"hidden", background:"var(--border-subtle)",
          display:"flex", alignItems:"center", justifyContent:"center",
          border:"2px solid var(--border-muted)",
        }}>
          {user.photoUrl
            ? <img src={user.photoUrl} alt={user.firstName} style={{width:"100%",height:"100%",objectFit:"cover"}} />
            : <span style={{fontSize:"13px",fontWeight:700,color:"var(--muted-body)"}}>{initials}</span>
          }
        </div>
        <span style={{fontSize:"15px",fontWeight:600,color:"var(--ink)"}}>
          {formatAdminTopBarLabel(user)}
        </span>
      </div>

      {/* ── Spacer ── */}
      <div style={{ flex:1 }} />

      {/* ── Right: logout ── */}
      <button onClick={handleLogout} style={{
        padding:"7px 10px", background:"transparent", border:"1px solid var(--border-muted)",
        borderRadius:"10px", cursor:"pointer", color:"var(--muted-body)", fontSize:"13px",
        fontWeight:600,
      }}>
        Log Out
      </button>
    </div>
  );
}
