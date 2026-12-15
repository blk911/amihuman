"use client";
// components/AppShell.tsx

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Megaphone, X, Volume2 } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { AppPageHero } from "@/components/AppPageHero";
import { PresenceHeartbeat } from "@/components/presence/PresenceHeartbeat";
import { isSiteAdmin } from "@/lib/user/display-name";
import { SiteAnnouncementModal } from "@/components/SiteAnnouncementModal";
import { IdleSessionGuard } from "@/components/IdleSessionGuard";
import { FirstSignInReminderModal } from "@/components/FirstSignInReminderModal";
import {
  AppAnnouncementBanner,
  AppBannerExpandButton,
  AppBannerIconButton,
  AppContentWrap,
  AppMain,
  AppMobileBackdrop,
} from "@/components/ui/app-chrome";
import type { User as PrismaUser } from "@prisma/client";

type Announcement = { id: string; title: string; body: string };
type AnnState = {
  announcement: Announcement;
  viewCount: number;
  dismissedAt: string | null;
} | null;

interface Props {
  user: PrismaUser;
  coverUrl: string | null;
  children: React.ReactNode;
  vaultNotificationCount?: number;
  verifiedHuman?: boolean;
}

export function AppShell({ user, coverUrl, children, vaultNotificationCount = 0, verifiedHuman = false }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [annState, setAnnState] = useState<AnnState>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalShowVoice, setModalShowVoice] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/announcement/current")
      .then((r) => r.json())
      .then((data) => {
        const raw = data?.announcement;
        if (!raw?.id) return;
        const announcement: Announcement = {
          id: String(raw.id),
          title: typeof raw.title === "string" ? raw.title : "",
          body: typeof raw.body === "string" ? raw.body : "",
        };
        const state: AnnState = {
          announcement,
          viewCount: data.viewCount ?? 0,
          dismissedAt: data.dismissedAt ?? null,
        };
        setAnnState(state);

        const { viewCount, dismissedAt } = state;
        if (dismissedAt || viewCount >= 2) return;

        const sessionKey = `ann_shown_${announcement.id}`;
        if (!sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, "1");
          const isFirstEverView = viewCount === 0;
          setModalShowVoice(isFirstEverView);
          fetch(`/api/announcement/${announcement.id}/view`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          });
          setAnnState((s) => (s ? { ...s, viewCount: s.viewCount + 1 } : s));
          setTimeout(() => setModalOpen(true), 700);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!annState) return;
    const { viewCount, dismissedAt } = annState;
    const onVault = pathname.startsWith("/family-vault");
    setBannerVisible(onVault && !dismissedAt && viewCount < 2);
  }, [pathname, annState]);

  const handleModalClose = () => setModalOpen(false);

  const handleDismissForever = async () => {
    if (!annState) return;
    setModalOpen(false);
    setBannerVisible(false);
    setAnnState((s) => (s ? { ...s, dismissedAt: new Date().toISOString() } : s));
    fetch(`/api/announcement/${annState.announcement.id}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dismiss: true }),
    });
  };

  const handleBannerDismiss = async () => {
    if (!annState) return;
    setBannerVisible(false);
    const newCount = annState.viewCount + 1;
    setAnnState((s) => (s ? { ...s, viewCount: newCount } : s));
    fetch(`/api/announcement/${annState.announcement.id}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
  };

  const handleBannerExpand = () => setModalOpen(true);

  const handleBannerPlayVoice = () => {
    setModalShowVoice(true);
    setModalOpen(true);
  };

  const isAdmin = user.role === "founder" || user.role === "admin";
  const pageHero = (
    <AppPageHero
      user={{
        firstName: user.firstName,
        lastName: user.lastName,
        photoUrl: user.photoUrl,
        role: user.role,
      }}
      coverUrl={coverUrl}
      onOpenMenu={() => setSidebarOpen(true)}
      verified={verifiedHuman}
    />
  );

  return (
    <>
      <IdleSessionGuard idleTimeoutMinutes={user.idleTimeoutMinutes ?? 5} />
      <PresenceHeartbeat disabled={isSiteAdmin(user.role)} />

      {/* First sign-in reminder modal — shows for first 3 logins, not for admins */}
      <FirstSignInReminderModal
        loginCount={user.loginCount ?? 0}
        isAdmin={isAdmin}
        onDismiss={() => {}}
      />

      {modalOpen && annState && (
        <SiteAnnouncementModal
          announcement={annState.announcement}
          viewCount={annState.viewCount}
          showVoice={modalShowVoice}
          onClose={handleModalClose}
          onDismissForever={handleDismissForever}
        />
      )}

      {sidebarOpen && <AppMobileBackdrop onClick={() => setSidebarOpen(false)} />}

      <AppSidebar user={user} open={sidebarOpen} vaultNotificationCount={vaultNotificationCount} />

      <AppMain>
        {pathname.startsWith("/discovery") ||
        pathname.startsWith("/admin/studios") ||
        pathname.startsWith("/admin/discovery") ||
        pathname.startsWith("/admin/social") ||
        pathname.startsWith("/admin/operators") ||
        pathname.startsWith("/admin/members") ||
        pathname.startsWith("/admin/invites") ||
        pathname.startsWith("/admin/service-catalog") ||
        pathname.startsWith("/admin/products/") ||
        pathname.startsWith("/admin/markets") ||
        pathname.startsWith("/admin/action-items") ||
        pathname.startsWith("/admin/intelligence") ? (
          // Full-bleed layout for Discovery, admin Studio tools, and market inspectors
          <>
            <div className="px-4 pt-3 md:px-6">{pageHero}</div>
            {children}
          </>
        ) : (
          <AppContentWrap className={pathname === "/invite" ? "app-content-pad--invite" : undefined}>
            {bannerVisible && annState && (
              <AppAnnouncementBanner>
                <Megaphone className="h-3.5 w-3.5 shrink-0 text-amber-600" />

                <AppBannerExpandButton onClick={handleBannerExpand}>
                  <span className="shrink-0 whitespace-nowrap text-[13px] font-bold text-amber-900">
                    {annState.announcement.title || "Announcement"}
                  </span>
                  <span className="shrink-0 text-[13px] text-amber-600">—</span>
                  <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] text-stone-500">
                    {(() => {
                      const body = annState.announcement.body ?? "";
                      return body.length > 90 ? `${body.slice(0, 90)}…` : body;
                    })()}
                  </span>
                  <span className="shrink-0 text-[13px] text-amber-700">→</span>
                </AppBannerExpandButton>

                <AppBannerIconButton onClick={handleBannerPlayVoice} title="Play voice message">
                  <Volume2 className="h-3.5 w-3.5" />
                </AppBannerIconButton>

                <AppBannerIconButton onClick={handleBannerDismiss} title="Dismiss">
                  <X className="h-[13px] w-[13px]" />
                </AppBannerIconButton>
              </AppAnnouncementBanner>
            )}

            {pageHero}
            {children}
          </AppContentWrap>
        )}
      </AppMain>
    </>
  );
}
