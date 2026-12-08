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
import { DemoNetworkControls } from "@/components/admin/DemoNetworkControls";
import { InviteResetRequestsList } from "@/components/admin/InviteResetRequestsList";
import { getPendingTrustRequestsSafe, serializeTrustGateRequests } from "@/lib/trust";
import { getDatabaseHostHint } from "@/lib/db/databaseHostHint";
import { formatDisplayName } from "@/lib/user/display-name";

const card: React.CSSProperties = {
  background: "white",
  borderRadius: "18px",
  border: "1px solid #e7e5e4",
  overflow: "hidden",
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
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
        id:true, token:true, recipientEmail:true, status:true, createdAt:true, expiresAt:true, acceptedAt:true,
        sender:{ select:{ id:true, firstName:true, lastName:true } },
      },
    }),
    loadWaitlistSafe(),
    getPendingTrustRequestsSafe(user.id),
  ]);

  const stats = [
    { label: "Members", value: totalMembers, color: "#7c3aed", hint: "Verified humans in network" },
    { label: "Invites", value: totalInvites, color: "#c026d3", hint: `${pendingInvites} pending` },
    { label: "Waitlist", value: waitlistCount, color: "#f59e0b", hint: "Waiting for verification" },
  ];

  const serializedTrustGate = serializeTrustGateRequests(pendingTrustRequests, user.id);

  const dbHost = getDatabaseHostHint();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Admin header card */}
      <div
        style={{
          ...card,
          padding: "24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "18px",
          background: "linear-gradient(135deg, #faf5ff, #fdf4ff)",
          border: "1px solid #e9d5ff",
        }}
      >
        <div>
          <p style={{ fontSize: "12px", fontWeight: 700, color: "#7c3aed", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Admin Dashboard
          </p>
          <p style={{ fontSize: "20px", fontWeight: 800, color: "#1c1917", margin: 0 }}>
            {formatDisplayName(user)}
          </p>
          <p style={{ fontSize: "14px", color: "#78716c", marginTop: "4px" }}>
            {user.email} · {user.role}
          </p>
        </div>
        <Link
          href="/profile"
          style={{
            padding: "12px 20px",
            background: "linear-gradient(135deg, #7c3aed, #c026d3)",
            color: "white",
            borderRadius: "12px",
            fontSize: "14px",
            fontWeight: 700,
            textDecoration: "none",
            whiteSpace: "nowrap",
            boxShadow: "0 4px 12px rgba(124,58,237,0.25)",
          }}
        >
          View profile →
        </Link>
      </div>

      {/* System info bar */}
      <p
        style={{
          margin: 0,
          fontSize: "11px",
          color: "#78716c",
          lineHeight: 1.5,
          padding: "0 4px",
        }}
        title="Matches DATABASE_URL on this server (host only)."
      >
        <strong style={{ color: "#57534e" }}>Database:</strong> {dbHost}
        <span style={{ margin: "0 8px", color: "#d6d3d1" }}>|</span>
        <strong style={{ color: "#57534e" }}>Invites:</strong> {totalInvites} total ({pendingInvites} pending)
        <span style={{ margin: "0 8px", color: "#d6d3d1" }}>|</span>
        <Link href="/admin/tools" style={{ color: "#7c3aed", fontWeight: 700 }}>
          Tools →
        </Link>
      </p>

      {/* Stats grid */}
      <div className="admin-stats-grid">
        {stats.map((stat) => (
          <div
            key={stat.label}
            style={{
              ...card,
              padding: "16px 20px",
              borderLeft: `4px solid ${stat.color}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
              <span style={{ fontSize: "28px", fontWeight: 800, color: "#1c1917", lineHeight: 1 }}>{stat.value}</span>
              <span style={{ fontSize: "14px", fontWeight: 700, color: "#57534e" }}>{stat.label}</span>
            </div>
            <div style={{ fontSize: "12px", color: "#78716c", marginTop: "4px" }}>{stat.hint}</div>
          </div>
        ))}
      </div>

      <IncomingIdentityAcks />

      <DashboardTrustUnitGate initialRequests={serializedTrustGate} currentUserId={user.id} />

      <AnnouncementComposer />

      <AdminLists members={recentMembers} invites={recentInvites} waitlist={recentWaitlist} />

      <InviteResetRequestsList />

      <DemoNetworkControls />

      <AdminIdentityQueue />
    </div>
  );
}
