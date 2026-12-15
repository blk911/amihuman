// app/(app)/layout.tsx
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import { AppShell } from "@/components/AppShell";
import { prisma } from "@/lib/db/prisma";
import { getVaultNotificationCount } from "@/lib/dashboard/vault-notification-count";
import { distinctTrustUnitCount, isVerifiedHuman } from "@/lib/universe/guarantee";
import { isProtectedAdminEmail } from "@/lib/profile/connect";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    let staleSessionCookie = false;
    try {
      staleSessionCookie = Boolean(cookies().get(SESSION_COOKIE_NAME)?.value);
    } catch {
      /* cookies() unavailable in this runtime phase — fall through to /login */
    }
    if (staleSessionCookie) {
      redirect("/api/auth/clear-stale-session");
    }
    redirect("/login");
  }

  let coverUrl: string | null = null;
  try {
    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { coverUrl: true },
    });
    coverUrl = profile?.coverUrl ?? null;
  } catch (err) {
    console.error("[AppLayout] profile lookup failed", err);
  }

  let verifiedHuman = false;
  if (!isProtectedAdminEmail(user.email)) {
    try {
      const units = await prisma.trustUnitMember.findMany({
        where: { userId: user.id },
        select: { trustUnit: { select: { members: { select: { userId: true } } } } },
      });
      verifiedHuman = isVerifiedHuman(
        distinctTrustUnitCount(units.map((row) => row.trustUnit.members.map((member) => member.userId))),
      );
    } catch (err) {
      console.error("[AppLayout] human guarantee lookup failed", err);
    }
  }

  let vaultNotificationCount = 0;
  try {
    vaultNotificationCount = await getVaultNotificationCount(user.id);
  } catch (err) {
    console.error("[AppLayout] vault notification count failed", err);
  }

  return (
    <div style={{ minHeight: "100vh", background: "#f8f7f4" }}>
      <AppShell user={user} coverUrl={coverUrl} vaultNotificationCount={vaultNotificationCount} verifiedHuman={verifiedHuman}>
        {children}
      </AppShell>
    </div>
  );
}
