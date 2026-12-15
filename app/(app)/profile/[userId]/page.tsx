"use client";
// Read-only view of another member's profile

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { Image as ImageIcon, MapPin } from "lucide-react";
import { FAMILY_ROLE_LABELS, type FamilyRole } from "@/types";
import { PostCard } from "@/components/PostCard";
import { displayRecipientsFromVisibility } from "@/lib/posts/displayRecipients";
import { ConnectRequestControl } from "@/components/profile/ConnectRequestControl";
import { VerifiedHumanBadge } from "@/components/universe/VerifiedHumanBadge";
import type { ConnectRequestState } from "@/lib/profile/connect";

type CurrentUser = {
  id: string;
  role: string;
};

type ProfileAccess = {
  full: boolean;
  pathLabel: string;
  requestState: ConnectRequestState;
  canRequest: boolean;
};

type MemberProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  photoUrl: string | null;
  role: string;
  verified?: boolean;
  createdAt: string;
  profile: {
    id: string;
    bio: string | null;
    familyRole: string | null;
    location: string | null;
    coverUrl: string | null;
    photos: Array<{ id: string; url: string; caption: string | null }>;
    posts: Array<{
      id: string;
      title?: string | null;
      body: string;
      imageUrl: string | null;
      createdAt: string;
      updatedAt?: string;
      _count?: { likes: number; comments: number };
      visibility?: Array<{ userId: string }>;
      profile: { user: { id: string; firstName: string; lastName: string; photoUrl: string | null } };
    }>;
  };
};

function initials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
}

export default function MemberProfilePage() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [profileUser, setProfileUser] = useState<MemberProfile | null>(null);
  const [access, setAccess] = useState<ProfileAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"timeline" | "photos">("timeline");
  const [familyMembers, setFamilyMembers] = useState<
    Array<{ id: string; firstName: string; lastName: string }>
  >([]);

  useEffect(() => {
    fetch("/api/members")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.members)) setFamilyMembers(data.members);
      })
      .catch(() => {});
  }, []);

  const memberMapForPosts = useMemo(() => {
    const m = new Map(familyMembers.map((x) => [x.id, x]));
    if (profileUser) {
      m.set(profileUser.id, {
        id: profileUser.id,
        firstName: profileUser.firstName,
        lastName: profileUser.lastName,
      });
    }
    return m;
  }, [familyMembers, profileUser]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const meRes = await fetch("/api/auth/me");
      if (!meRes.ok) {
        router.push("/login");
        return;
      }

      const me = await meRes.json();
      if (me.id === params.userId) {
        router.push("/profile");
        return;
      }

      const memberRes = await fetch(`/api/members/${params.userId}`);
      if (!memberRes.ok) {
        setLoading(false);
        return;
      }

      const data = await memberRes.json();
      if (!cancelled) {
        setCurrentUser(me);
        setProfileUser(data.user);
        setAccess(data.access ?? { full: true, pathLabel: "", requestState: "none", canRequest: false });
        document.title = `${data.user.firstName} ${data.user.lastName} · AMIHUMAN.NET`;
        setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [params.userId, router]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-40 bg-stone-200 rounded-2xl" />
        <div className="h-8 bg-stone-200 rounded-lg w-48" />
        <div className="h-4 bg-stone-200 rounded w-64" />
      </div>
    );
  }

  if (!currentUser || !profileUser?.profile) {
    return <div className="alert-error">Failed to load profile.</div>;
  }

  const profile = profileUser.profile;
  const userInitials = initials(profileUser.firstName, profileUser.lastName);
  const memberSince = new Date(profileUser.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const canSendInvite = currentUser.role === "founder" || currentUser.role === "admin";
  const isSiteAdmin = profileUser.role === "founder" || profileUser.role === "admin";

  return (
    <div className="space-y-6">
      <div className="profile-card">
        <div className="relative h-36 bg-gradient-to-br from-stone-200 to-stone-300 rounded-t-2xl overflow-hidden">
          {profile.coverUrl && (
            <img src={profile.coverUrl} alt="Cover" className="w-full h-full object-cover" />
          )}
        </div>

        <div className="px-6 pb-6">
          <div className="flex items-end justify-between -mt-10 mb-4">
            <div className="w-20 h-20 rounded-full overflow-hidden border-4 border-white bg-stone-200 shadow flex items-center justify-center">
              {profileUser.photoUrl ? (
                <img src={profileUser.photoUrl} alt={profileUser.firstName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl font-bold text-stone-500">{userInitials}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="h-8 w-16" aria-hidden />
              {access?.full && access.requestState === "friends" ? (
                <ConnectRequestControl
                  targetId={profileUser.id}
                  requestState="friends"
                  canRequest={false}
                  pathLabel=""
                  friends
                />
              ) : null}
              {canSendInvite && profileUser.email ? (
                <button
                  onClick={() => { window.location.href = `/invite?prefill=${encodeURIComponent(profileUser.email ?? "")}`; }}
                  className="btn-primary text-xs px-3 py-1.5"
                >
                  👋 Send Invite
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="flex items-center gap-2 text-xl font-bold text-stone-900 tracking-tight">
              {profileUser.firstName} {profileUser.lastName}
              {profileUser.verified ? <VerifiedHumanBadge /> : null}
            </h1>
            {access && !access.full ? (
              <div className="mt-3 min-h-[120px] rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-4">
                <ConnectRequestControl
                  targetId={profileUser.id}
                  requestState={access.requestState}
                  canRequest={access.canRequest}
                  pathLabel={access.pathLabel}
                />
              </div>
            ) : null}
            {access?.full && isSiteAdmin ? (
              <p className="text-sm text-amber-700 font-bold">
                SITE ADMIN
              </p>
            ) : null}
            {access?.full && profile.familyRole ? (
              <p className="text-sm text-stone-500 font-medium">
                {FAMILY_ROLE_LABELS[profile.familyRole as FamilyRole] ?? profile.familyRole}
              </p>
            ) : null}
            {access?.full && profile.location ? (
              <p className="flex items-center gap-1.5 text-sm text-stone-400">
                <MapPin className="w-3.5 h-3.5" /> {profile.location}
              </p>
            ) : null}
            {access?.full && profile.bio ? (
              <p className="text-sm text-stone-600 leading-relaxed mt-2 pt-2 border-t border-stone-100">
                {profile.bio}
              </p>
            ) : null}
            {access?.full ? <p className="text-xs text-stone-400 pt-1">Member since {memberSince}</p> : null}
          </div>
        </div>
      </div>

      {access?.full ? (
      <>
      <div className="flex border-b border-stone-200">
        {(["timeline", "photos"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-5 py-2.5 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
              activeTab === tab
                ? "border-stone-900 text-stone-900"
                : "border-transparent text-stone-500 hover:text-stone-700"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "timeline" && (
        <div className="space-y-4">
          {profile.posts.length === 0 ? (
            <div className="text-center py-12 text-stone-400 text-sm">
              No posts yet.
            </div>
          ) : (
            profile.posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUser.id}
                canDelete={false}
                privateRecipients={displayRecipientsFromVisibility(
                  post.visibility,
                  post.profile.user.id,
                  memberMapForPosts,
                )}
              />
            ))
          )}
        </div>
      )}

      {activeTab === "photos" && (
        <div className="space-y-4">
          {profile.photos.length === 0 ? (
            <div className="text-center py-16 text-stone-400 text-sm space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto text-stone-300" />
              <p>No photos yet</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {profile.photos.map((photo) => (
                <div key={photo.id} className="aspect-square rounded-xl overflow-hidden bg-stone-100">
                  <img src={photo.url} alt={photo.caption ?? ""} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </>
      ) : null}
    </div>
  );
}
