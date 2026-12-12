"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { Image as ImageIcon, Plus, X, Globe, Lock } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { postScopeShareLabel } from "@/lib/posts/scope-labels";
import { checkBrowserPostMediaFile } from "@/lib/media/image-sniff";
import {
  BROWSER_POST_MEDIA_ACCEPT,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
} from "@/lib/media/upload-limits";
import { preparePostMediaForSubmit } from "@/lib/posts/upload-post-media-client";

type Member = { id: string; firstName: string; lastName: string; photoUrl: string | null };

type FeedPost = {
  id: string;
  title?: string | null;
  body: string;
  imageUrl: string | null;
  createdAt: string;
  updatedAt?: string;
  scope?: string | null;
  _count?: { likes: number; comments: number; thumbsUp?: number; thumbsDown?: number };
  visibility?: Array<{ userId: string }>;
  profile: {
    user: {
      id: string;
      firstName: string;
      lastName: string;
      photoUrl: string | null;
    };
  };
};

const tabs = [
  { key: "all", label: "All Posts" },
  { key: "mine", label: "My Posts" },
  { key: "linked", label: "Linked to Me" },
] as const;

type TabKey = typeof tabs[number]["key"];

export function FamilyFeedClient({ currentUserId, posts }: { currentUserId: string; posts: FeedPost[] }) {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [items, setItems] = useState(posts);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [visibleTo, setVisibleTo] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/members")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.members)) {
          setMembers(data.members);
        }
      })
      .catch(() => {});
  }, [currentUserId]);

  const visiblePosts = useMemo(() => {
    if (activeTab === "mine") {
      return items.filter((post) => post.profile.user.id === currentUserId);
    }

    if (activeTab === "linked") {
      return items.filter((post) => post.visibility?.some((row) => row.userId === currentUserId));
    }

    return items;
  }, [activeTab, currentUserId, items]);

  const handleDelete = async (postId: string) => {
    await fetch(`/api/profile/posts?postId=${postId}`, { method: "DELETE" });
    setItems((current) => current.filter((post) => post.id !== postId));
  };

  const handleImageSelect = (file: File) => {
    setError("");
    void (async () => {
      const r = await checkBrowserPostMediaFile(file);
      if (!r.ok) {
        setError(r.error);
        clearImage();
        return;
      }
      setImageFile(file);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImagePreview(URL.createObjectURL(file));
    })();
  };

  const clearImage = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const resetComposer = () => {
    setTitle("");
    setBody("");
    setImageUrl("");
    setVisibleTo([]);
    clearImage();
  };

  const handleCreatePost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;

    setSubmitting(true);
    setError("");

    try {
      let res: Response;
      let blobAttachmentUrl: string | undefined;
      let multipartFile: File | null = imageFile;

      if (imageFile) {
        try {
          const prepared = await preparePostMediaForSubmit(imageFile);
          if (prepared.kind === "blob") {
            blobAttachmentUrl = prepared.url;
            multipartFile = null;
          }
        } catch (uploadErr) {
          setError(uploadErr instanceof Error ? uploadErr.message : "Upload failed");
          return;
        }
      }

      const resolvedImageUrl =
        (blobAttachmentUrl ?? "").trim() || (imageUrl.trim() ? imageUrl.trim() : undefined);

      if (multipartFile) {
        const formData = new FormData();
        if (title.trim()) formData.append("title", title.trim());
        formData.append("body", body.trim());
        formData.append("image", multipartFile);
        if (resolvedImageUrl) formData.append("imageUrl", resolvedImageUrl);
        const scope = visibleTo.length > 0 ? "PRIVATE" : "FAMILY";
        formData.append("scope", scope);
        if (visibleTo.length > 0) formData.append("visibleTo", JSON.stringify(visibleTo));
        res = await fetch("/api/profile/posts", { method: "POST", body: formData });
      } else {
        const scope = visibleTo.length > 0 ? "PRIVATE" : "FAMILY";
        res = await fetch("/api/profile/posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || undefined,
            body: body.trim(),
            imageUrl: resolvedImageUrl,
            scope,
            visibleTo: visibleTo.length > 0 ? visibleTo : undefined,
          }),
        });
      }

      const rawBody = await res.text();
      let data: {
        error?: string;
        code?: string;
        post?: FeedPost & {
          createdAt: string;
          profile: FeedPost["profile"] & { createdAt?: string; updatedAt?: string };
        };
      } = {};
      if (rawBody) {
        try {
          data = JSON.parse(rawBody) as typeof data;
        } catch {
          /* non-JSON (e.g. HTML error page) */
        }
      }
      if (!res.ok) {
        if (res.status === 413) {
          setError(
            `That attachment is too large for the server (images max ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)} MB, videos max ${MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024)} MB).`,
          );
        } else if (data?.code === "NOT_ALLOWED_FOR_SCOPE") {
          setError("You don't have access to post in that space.");
        } else {
          setError(data?.error ?? "Could not create post");
        }
        return;
      }

      const raw = data.post as FeedPost & {
        createdAt: string;
        profile: FeedPost["profile"] & { createdAt?: string; updatedAt?: string };
      };
      setItems((current) => [
        {
          ...raw,
          createdAt: new Date(raw.createdAt).toISOString(),
          visibility: raw.visibility ?? visibleTo.map((userId) => ({ userId })),
        },
        ...current,
      ]);
      setActiveTab("all");
      resetComposer();
      setComposerOpen(false);
    } catch (err: any) {
      setError(err?.message ?? "Could not create post");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="feed-tabs-bar flex items-end gap-3 border-b border-stone-200">
        <button
          type="button"
          onClick={() => setComposerOpen((value) => !value)}
          className={`mb-[-1px] inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
            composerOpen
              ? "border-stone-900 text-stone-900"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          <Plus className="h-4 w-4" />
          Post
        </button>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === tab.key
                ? "border-stone-900 text-stone-900"
                : "border-transparent text-stone-500 hover:text-stone-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {composerOpen && (
        <form onSubmit={handleCreatePost} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          {error && (
            <div className="mb-3 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          <div className="space-y-3">
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Title (optional)"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-stone-400"
            />
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={8}
              placeholder="Share something with your family..."
              className="min-h-40 w-full resize-y rounded-xl border border-stone-200 px-3 py-2 text-sm leading-relaxed outline-none focus:border-stone-400"
            />
            {/* Visibility selector */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500 shrink-0">
                {visibleTo.length === 0
                  ? <><Globe className="h-3.5 w-3.5" /> Visible to:</>
                  : <><Lock className="h-3.5 w-3.5" /> Visible to:</>
                }
              </div>
              <div className="flex flex-wrap gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => setVisibleTo([])}
                  className={`rounded-full px-3 py-0.5 text-xs font-semibold border transition-colors ${
                    visibleTo.length === 0
                      ? "bg-stone-900 text-white border-stone-900"
                      : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                  }`}
                >
                  Everyone
                </button>
                {members.filter((m) => m.id !== currentUserId).map((member) => {
                  const selected = visibleTo.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() =>
                        setVisibleTo((prev) =>
                          selected ? prev.filter((id) => id !== member.id) : [...prev, member.id]
                        )
                      }
                      className={`rounded-full px-3 py-0.5 text-xs font-semibold border transition-colors ${
                        selected
                          ? "bg-stone-900 text-white border-stone-900"
                          : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                      }`}
                    >
                      {member.firstName}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="Image URL (optional)"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-stone-400"
            />
          </div>

          <div className="mt-3 flex items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              {imagePreview && (
                <div className="relative h-20 w-20 overflow-hidden rounded-xl bg-stone-100">
                  {imageFile?.type.startsWith("video/") ? (
                    <video
                      src={imagePreview}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img src={imagePreview} alt="Selected attachment" className="h-full w-full object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={clearImage}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept={BROWSER_POST_MEDIA_ACCEPT}
                className="hidden"
                onChange={(event) => event.target.files?.[0] && handleImageSelect(event.target.files[0])}
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
              >
                <ImageIcon className="h-4 w-4" />
                Photo / video
              </button>
            </div>
            <button
              type="submit"
              disabled={submitting || !body.trim()}
              className="rounded-xl bg-stone-950 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Posting..." : "Post"}
            </button>
          </div>
        </form>
      )}

      {visiblePosts.length === 0 ? (
        <div className="text-center py-12 text-stone-400 text-sm">
          No posts here yet.
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              canDelete={post.profile.user.id === currentUserId}
              onDelete={handleDelete}
              onEdited={(updated) =>
                setItems((current) =>
                  current.map((item) =>
                    item.id === updated.id
                      ? { ...item, title: updated.title, body: updated.body, updatedAt: updated.updatedAt }
                      : item,
                  ),
                )
              }
              shareScope={postScopeShareLabel(post.scope ?? "FAMILY")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
