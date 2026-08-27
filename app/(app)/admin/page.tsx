// app/(app)/admin/page.tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { loadRecentMembersForAdmin, loadWaitlistSafe } from "@/lib/admin/safe-data";
import { AdminLists } from "@/components/admin/AdminLists";
import { AnnouncementComposer } from "@/components/admin/AnnouncementComposer";
import { AdminIdentityQueue } from "@/components/admin/AdminIdentityQueue";
import { IncomingIdentityAcks } from "@/components/dashboard/IncomingIdentityAcks";
import { DashboardTrustUnitGate } from "@/components/dashboard/DashboardTrustUnitGate";
import { getPendingTrustRequestsSafe, serializeTrustGateRequests } from "@/lib/trust";
import { getDatabaseHostHint } from "@/lib/db/databaseHostHint";
import { formatDisplayName } from "@/lib/user/display-name";

const card = {
  background:"var(--surface-elevated)", borderRadius:"16px",
  border:"1px solid var(--border-subtle)", overflow:"hidden",
  boxShadow:"0 1px 4px rgba(36,26,21,0.06)",
};

const isAdmin = (role: string) => role === "founder" || role === "admin";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isAdmin(user.role)) redirect("/dashboard");

  const [
    totalMembers,
    totalInvites,
    pendingInvites,
    waitlistCount,
    recentMembers,
    recentInvites,
    recentWaitlist,
    pendingTrustRequests,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.invite.count(),
    prisma.invite.count({ where:{ status:"PENDING" } }),
    prisma.waitlist.count().catch(() => 0),
    loadRecentMembersForAdmin(),
    prisma.invite.findMany({
      orderBy:{ createdAt:"desc" },
      take: 50,
      select:{
        id:true, recipientEmail:true, status:true, createdAt:true, expiresAt:true, acceptedAt:true,
        sender:{ select:{ id:true, firstName:true, lastName:true } },
      },
    }),
    loadWaitlistSafe(),
    getPendingTrustRequestsSafe(user.id),
  ]);

  const stats = [
    { label:"Members", value:totalMembers, color:"#C2447A", hint:"Accounts in the family network" },
    { label:"Invites", value:totalInvites, color:"#C9A15C", hint:`${pendingInvites} pending` },
    { label:"Waitlist", value:waitlistCount, color:"#A6672A", hint:"People waiting for an invite" },
  ];

  const serializedTrustGate = serializeTrustGateRequests(pendingTrustRequests, user.id);

  const dbHost = getDatabaseHostHint();

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"28px"}}>
      <div style={{...card,padding:"22px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:"18px",background:"linear-gradient(135deg,var(--urgent-bg),var(--accent-soft))"}}>
        <div>
          <p style={{fontSize:"14px",fontWeight:700,color:"var(--urgent-ink)",marginBottom:"4px"}}>
            Signed in as admin
          </p>
          <p className="font-display" style={{fontSize:"18px",fontWeight:700,color:"var(--ink)"}}>
            {formatDisplayName(user)}
          </p>
          <p style={{fontSize:"14px",color:"var(--muted-body)",marginTop:"2px"}}>
            {user.email} · {user.role}
          </p>
        </div>
        <Link href="/profile" style={{padding:"10px 18px",background:"var(--accent)",color:"white",borderRadius:"10px",fontSize:"14px",fontWeight:700,textDecoration:"none",whiteSpace:"nowrap"}}>
          View profile →
        </Link>
      </div>

      <p
        style={{
          margin: 0,
          fontSize: "11px",
          color: "var(--muted-body)",
          lineHeight: 1.5,
          padding: "0 4px",
        }}
        title="Matches DATABASE_URL on this server (host only). If this differs from your laptop .env.production.local host, you were querying a different database."
      >
        <strong style={{ color: "var(--muted-body)" }}>Database:</strong> {dbHost}
        <span style={{ margin: "0 8px", color: "var(--border-muted)" }}>|</span>
        <strong style={{ color: "var(--muted-body)" }}>Invite rows:</strong> {totalInvites} total ({pendingInvites} pending)
        <span style={{ margin: "0 8px", color: "var(--border-muted)" }}>|</span>
        <Link href="/admin/tools" style={{ color: "var(--info)", fontWeight: 700 }}>
          Tools / Scripts / Services →
        </Link>
      </p>

      <div className="admin-stats-grid">
        {stats.map((stat) => (
          <div key={stat.label} style={{...card, padding:"12px 16px", borderLeft:`4px solid ${stat.color}`}}>
            <div style={{display:"flex",alignItems:"baseline",gap:"8px"}}>
              <span style={{fontSize:"22px",fontWeight:800,color:"var(--ink)",lineHeight:1}}>{stat.value}</span>
              <span style={{fontSize:"13px",fontWeight:700,color:"var(--ink)"}}>{stat.label}</span>
            </div>
            <div style={{fontSize:"12px",color:"var(--muted-body)",marginTop:"3px"}}>{stat.hint}</div>
          </div>
        ))}
      </div>

      <IncomingIdentityAcks />

      <DashboardTrustUnitGate initialRequests={serializedTrustGate} currentUserId={user.id} />

      <AnnouncementComposer />

      <AdminLists members={recentMembers} invites={recentInvites} waitlist={recentWaitlist} />

      <AdminIdentityQueue />
    </div>
  );
}
