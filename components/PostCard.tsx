"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pencil, Send, Trash2, Users } from "lucide-react";
import { isVideoAttachmentUrl } from "@/lib/media/upload-limits";
import { updatePostClient } from "@/lib/feed/update-post-client";
import { MarkdownComposerField } from "@/components/posts/MarkdownComposerField";
import { PostBody } from "@/components/posts/PostBody";
import { postBodyWordPreview } from "@/lib/posts/body-preview";

type Reply = {
  id: string;
  body: string;
  createdAt: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    photoUrl: string | null;
  };
};

type Post = {
  id: string;
  title?: string | null;
  body: string;
  imageUrl: string | null;
  createdAt: string;
  updatedAt?: string | null;
  scope?: string | null;
  _count?: { likes: number; comments: number; thumbsUp?: number; thumbsDown?: number };
  profile: {
    user: {
      id: string;
      firstName: string;
      lastName: string;
      photoUrl: string | null;
    };
  };
};

type Props = {
  post: Post;
  currentUserId: string;
  canDelete: boolean;
  onDelete?: (postId: string) => void;
  onEdited?: (post: { id: string; title: string | null; body: string; updatedAt: string }) => void;
  /** When set, shows a scope label instead of listing private recipients. */
  shareScope?: string;
  /** Private-thread recipients (omit when using shareScope). */
  privateRecipients?: Array<{ id: string; displayName: string }>;
  /** Dashboard feed: larger media, audience pill, relative time. */
  presentation?: "classic" | "social";
};

function initials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
}

function timeLabel(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function postWasEdited(createdAt: string, updatedAt?: string | null) {
  if (!updatedAt) return false;
  const created = new Date(createdAt).getTime();
  const updated = new Date(updatedAt).getTime();
  if (Number.isNaN(created) || Number.isNaN(updated)) return false;
  return updated - created > 1500;
}

function relativeTimeLabel(value: string) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return timeLabel(value);
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return timeLabel(value);
}

function PrivateRecipientsInline({ people }: { people: Array<{ id: string; displayName: string }> }) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [truncated, setTruncated] = useState(false);
  const summary = people.map((p) => p.displayName).join(", ");

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const measure = () => {
      setTruncated(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [summary]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popoverOpen]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onDoc = (e: MouseEvent) => {
      const root = wrapRef.current;
      if (root && !root.contains(e.target as Node)) setPopoverOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [popoverOpen]);

  const showMoreControl = truncated || people.length > 4;

  return (
    <div
      ref={wrapRef}
      className="relative flex max-w-[min(100%,280px)] flex-shrink-0 flex-col items-end gap-1 text-right min-[480px]:max-w-[340px]"
    >
      <div className="flex items-start justify-end gap-1">
        <div
          ref={textRef}
          className="text-xs leading-snug text-stone-500"
          style={{
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            wordBreak: "break-word",
          }}
          title={summary}
        >
          <span className="font-semibold text-stone-600">With </span>
          {summary}
        </div>
        {showMoreControl && (
          <button
            type="button"
            className="flex-shrink-0 rounded px-1 py-0.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
            aria-expanded={popoverOpen}
            aria-haspopup="dialog"
            title="All recipients"
            onClick={(e) => {
              e.stopPropagation();
              setPopoverOpen((v) => !v);
            }}
          >
            more…
          </button>
        )}
      </div>

      {popoverOpen && (
        <div
          role="dialog"
          aria-label="Conversation recipients"
          className="absolute right-0 top-full z-30 mt-1 min-w-[200px] max-w-[min(calc(100vw-32px),280px)] rounded-xl border border-stone-200 bg-white py-2 shadow-lg"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 border-b border-stone-100 px-3 pb-2 text-[11px] font-bold uppercase tracking-wide text-stone-500">
            <Users className="h-3.5 w-3.5" aria-hidden />
            In this thread
          </div>
          <ul className="max-h-48 overflow-y-auto px-3 pt-2 text-sm text-stone-700">
            {people.map((p) => (
              <li key={p.id} className="py-1 leading-snug">
                {p.displayName}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function PostCard({
  post,
  currentUserId,
  canDelete,
  onDelete,
  onEdited,
  privateRecipients,
  shareScope,
  presentation = "classic",
}: Props) {
  const author = post.profile.user;
  const [myVote, setMyVote] = useState<1 | -1 | 0>(0);
  const [score, setScore] = useState(0);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [replyCount, setReplyCount] = useState(0);
  const [replyBody, setReplyBody] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingReplyBody, setEditingReplyBody] = useState("");
  const [photoOpen, setPhotoOpen] = useState(false);
  const [content, setContent] = useState({
    title: post.title ?? null,
    body: post.body,
    updatedAt: post.updatedAt ?? null,
  });
  const [editing, setEditing] = useState(false);
  const [bodyExpanded, setBodyExpanded] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [editTitle, setEditTitle] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const authorInitials = useMemo(() => initials(author.firstName, author.lastName), [author.firstName, author.lastName]);
  const social = presentation === "social";
  const stamp = social ? relativeTimeLabel(post.createdAt) : timeLabel(post.createdAt);
  const isAuthor = author.id === currentUserId;
  const edited = postWasEdited(post.createdAt, content.updatedAt);
  const bodyPreview = useMemo(() => postBodyWordPreview(content.body), [content.body]);
  const showFullBody = bodyExpanded || !bodyPreview.truncated;

  useEffect(() => {
    setContent({
      title: post.title ?? null,
      body: post.body,
      updatedAt: post.updatedAt ?? null,
    });
    setEditing(false);
    setBodyExpanded(false);
  }, [post.id, post.title, post.body, post.updatedAt]);

  function startEdit() {
    setEditBody(content.body);
    setEditTitle(content.title?.trim() ? content.title : null);
    setEditError("");
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setEditError("");
  }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    const body = editBody.trim();
    if (!body && !post.imageUrl) {
      setEditError("Post must include some text.");
      return;
    }
    setSavingEdit(true);
    setEditError("");
    const result = await updatePostClient(post.id, {
      body,
      ...(editTitle !== null ? { title: editTitle } : {}),
    });
    setSavingEdit(false);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    setContent({
      title: result.post.title,
      body: result.post.body,
      updatedAt: result.post.updatedAt,
    });
    setEditing(false);
    setBodyExpanded(false);
    onEdited?.({
      id: result.post.id,
      title: result.post.title,
      body: result.post.body,
      updatedAt: result.post.updatedAt,
    });
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/posts/${post.id}/votes`).then((res) => (res.ok ? res.json() : null)),
      fetch(`/api/posts/${post.id}/replies?summary=1`).then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([votes, summary]) => {
        if (cancelled) return;
        if (votes) {
          setMyVote(votes.vote === 1 || votes.vote === -1 ? votes.vote : 0);
          setScore(typeof votes.score === "number" ? votes.score : 0);
        }
        if (summary && typeof summary.count === "number") setReplyCount(summary.count);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [post.id]);

  async function loadReplies() {
    const res = await fetch(`/api/posts/${post.id}/replies`);
    if (!res.ok) return;
    const data = await res.json();
    setReplies(data.replies ?? []);
    if (typeof data.count === "number") setReplyCount(data.count);
    setRepliesLoaded(true);
  }

  const handleToggleReplies = async () => {
    const nextOpen = !repliesOpen;
    setRepliesOpen(nextOpen);
    if (nextOpen && !repliesLoaded) await loadReplies();
  };

  const castVote = async (value: 1 | -1) => {
    const next = myVote === value ? 0 : value;
    const previousVote = myVote;
    const previousScore = score;
    setMyVote(next);
    setScore((current) => current + (next - previousVote));
    try {
      const res = await fetch(`/api/posts/${post.id}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error("VOTE_FAILED");
      setMyVote(data.vote === 1 || data.vote === -1 ? data.vote : 0);
      setScore(typeof data.score === "number" ? data.score : 0);
    } catch {
      setMyVote(previousVote);
      setScore(previousScore);
    }
  };

  const handleSubmitReply = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = replyBody.trim();
    if (!body) return;
    setReplySubmitting(true);
    const res = await fetch(`/api/posts/${post.id}/replies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.reply) {
      setReplies((items) => [...items, data.reply]);
      setReplyCount(typeof data.count === "number" ? data.count : replyCount + 1);
      setReplyBody("");
      setRepliesLoaded(true);
      setRepliesOpen(true);
    }
    setReplySubmitting(false);
  };

  const handleSaveReply = async (replyId: string) => {
    const body = editingReplyBody.trim();
    if (!body) return;
    const res = await fetch(`/api/posts/${post.id}/replies/${replyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.reply) return;
    setReplies((items) => items.map((item) => (item.id === replyId ? data.reply : item)));
    setEditingReplyId(null);
  };

  const handleDeleteReply = async (replyId: string) => {
    const res = await fetch(`/api/posts/${post.id}/replies/${replyId}`, { method: "DELETE" });
    const data = await res.json().catch(() => null);
    if (!res.ok) return;
    setReplies((items) => items.filter((item) => item.id !== replyId));
    setReplyCount(typeof data?.count === "number" ? data.count : Math.max(0, replyCount - 1));
  };

  return (
    <div className="post-card group min-w-0" style={{padding: social ? 0 : undefined, overflow: "hidden"}}>
      <div className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-1 ${social ? "px-3.5 pt-3.5" : ""}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className={`${social ? "h-10 w-10" : "w-8 h-8"} rounded-full overflow-hidden bg-stone-200 flex-shrink-0 flex items-center justify-center relative`}>
            {author.photoUrl ? (
              <img
                src={author.photoUrl}
                alt=""
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  const fallback = e.currentTarget.nextSibling as HTMLElement;
                  if (fallback) fallback.style.display = "flex";
                }}
              />
            ) : null}
            <span
              className="text-xs font-bold text-stone-500 absolute inset-0 flex items-center justify-center"
              style={{ display: author.photoUrl ? "none" : "flex" }}
            >
              {authorInitials}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-stone-900">
              {author.firstName} {author.lastName}
            </p>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-stone-400">
              <span>{stamp}</span>
              {edited ? <span>Edited</span> : null}
              {social && shareScope ? (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-600">
                  {shareScope}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        {!social && shareScope ? (
          <span className="max-w-[min(100%,240px)] text-right text-xs font-semibold text-violet-800">{shareScope}</span>
        ) : !social && privateRecipients && privateRecipients.length > 0 ? (
          <PrivateRecipientsInline people={privateRecipients} />
        ) : null}
      </div>

      {editing ? (
        <form onSubmit={(event) => void saveEdit(event)} className={`flex flex-col gap-2 ${social ? "px-3.5" : ""}`}>
          {editTitle !== null ? (
            <input
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              aria-label="Post title"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-stone-400"
            />
          ) : null}
          <MarkdownComposerField
            value={editBody}
            onChange={setEditBody}
            rows={8}
            ariaLabel="Post text"
            className="min-h-40 w-full resize-y rounded-xl border border-stone-200 px-3 py-2 text-sm leading-relaxed text-stone-800 outline-none focus:border-stone-400"
          />
          {editError ? (
            <p role="alert" className="m-0 text-[12px] font-medium text-red-700">{editError}</p>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={cancelEdit}
              disabled={savingEdit}
              className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit || (!editBody.trim() && !post.imageUrl)}
              className="rounded-full bg-stone-900 px-3 py-1.5 text-[12px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingEdit ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {content.title ? (
            <p className={`break-words text-sm font-semibold text-stone-900 ${social ? "px-3.5" : ""}`}>{content.title}</p>
          ) : null}
          {content.body.trim() ? (
          <div className={`min-w-0 break-words text-sm leading-relaxed text-stone-700 [overflow-wrap:anywhere] ${social ? "px-3.5" : ""}`}>
            <PostBody
              text={showFullBody ? content.body : bodyPreview.text}
              trailing={
                bodyPreview.truncated ? (
                  <button
                    type="button"
                    aria-expanded={bodyExpanded}
                    onClick={() => setBodyExpanded((open) => !open)}
                    className="inline cursor-pointer whitespace-nowrap border-0 bg-transparent p-0 align-baseline text-sm font-semibold text-violet-700 hover:underline"
                  >
                    {bodyExpanded ? "less" : "… more"}
                  </button>
                ) : null
              }
            />
          </div>
          ) : null}
        </>
      )}
      {post.imageUrl &&
        (isVideoAttachmentUrl(post.imageUrl) ? (
          <video
            src={post.imageUrl}
            controls
            playsInline
            className={`block h-auto w-full max-w-full bg-stone-950 ${social ? "mt-3" : "mt-3 rounded-[14px]"}`}
            style={{ maxHeight: 520 }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            className={`block w-full border-0 bg-transparent p-0 ${social ? "mt-3 px-3.5" : "mt-3"}`}
            aria-label="View photo"
          >
            <img
              src={post.imageUrl}
              alt=""
              className="block h-auto w-full max-w-full rounded-[14px] object-cover"
              style={{ maxHeight: 520 }}
            />
          </button>
        ))}

      {photoOpen && post.imageUrl && !isVideoAttachmentUrl(post.imageUrl) ? (
        <div
          role="dialog"
          aria-label="Photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPhotoOpen(false)}
        >
          <img src={post.imageUrl} alt="" className="max-h-full max-w-full object-contain" />
        </div>
      ) : null}

      <div
        className={`mt-1 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-3 ${social ? "px-3.5 pb-3" : ""}`}
      >
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            aria-pressed={myVote === 1}
            aria-label="Upvote"
            onClick={() => void castVote(1)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-0 bg-transparent ${myVote === 1 ? "text-violet-700" : "text-stone-400 hover:text-violet-700"}`}
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <span className={`min-w-[1.25rem] text-center text-[13px] font-semibold ${score > 0 ? "text-violet-700" : "text-stone-500"}`}>{score}</span>
          <button
            type="button"
            aria-pressed={myVote === -1}
            aria-label="Downvote"
            onClick={() => void castVote(-1)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-0 bg-transparent ${myVote === -1 ? "text-violet-700" : "text-stone-400 hover:text-violet-700"}`}
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          aria-expanded={repliesOpen}
          onClick={() => void handleToggleReplies()}
          className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold text-violet-700 hover:underline"
        >
          Reply{replyCount > 0 ? ` ${replyCount}` : ""}
        </button>
        {isAuthor && !editing ? (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold text-stone-500 hover:text-violet-700"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            onClick={() => onDelete?.(post.id)}
            title="Delete"
            aria-label="Delete post"
            className="ml-auto inline-flex items-center border-0 bg-transparent p-0 text-stone-400 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {repliesOpen ? (
        <div className={`space-y-3 border-t border-stone-100 pt-3 ${social ? "px-3.5 pb-3.5" : ""}`}>
          {replies.map((reply) => {
            const replyInitials = initials(reply.user.firstName, reply.user.lastName);
            const canEditReply = reply.user.id === currentUserId;
            const canDeleteReply = canEditReply || isAuthor;
            return (
              <div key={reply.id} className="flex gap-2.5">
                <div className="relative flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone-200">
                  {reply.user.photoUrl ? (
                    <img src={reply.user.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-[10px] font-bold text-stone-500">{replyInitials}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[13px] font-bold text-stone-900">
                    {reply.user.firstName} {reply.user.lastName}
                    <span className="ml-2 text-[11px] font-medium text-stone-400">{timeLabel(reply.createdAt)}</span>
                  </p>
                  {editingReplyId === reply.id ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleSaveReply(reply.id);
                      }}
                      className="mt-1 flex flex-col gap-1.5"
                    >
                      <textarea
                        value={editingReplyBody}
                        onChange={(event) => setEditingReplyBody(event.target.value)}
                        rows={3}
                        aria-label="Edit reply"
                        className="min-h-16 w-full resize-y rounded-xl border border-stone-200 px-3 py-2 text-sm leading-relaxed text-stone-800 outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingReplyId(null)} className="border-0 bg-transparent text-[12px] font-semibold text-stone-500">Cancel</button>
                        <button type="submit" disabled={!editingReplyBody.trim()} className="border-0 bg-transparent text-[12px] font-semibold text-violet-700 disabled:opacity-40">Save</button>
                      </div>
                    </form>
                  ) : (
                    <div className="min-w-0 break-words text-[13px] leading-relaxed text-stone-700 [overflow-wrap:anywhere]">
                      <PostBody text={reply.body} />
                    </div>
                  )}
                  {editingReplyId !== reply.id && (canEditReply || canDeleteReply) ? (
                    <div className="mt-0.5 flex gap-3">
                      {canEditReply ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReplyId(reply.id);
                            setEditingReplyBody(reply.body);
                          }}
                          className="border-0 bg-transparent p-0 text-[11px] font-semibold text-violet-700"
                        >
                          Edit
                        </button>
                      ) : null}
                      {canDeleteReply ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteReply(reply.id)}
                          className="border-0 bg-transparent p-0 text-[11px] font-semibold text-stone-400 hover:text-red-600"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          <form onSubmit={(event) => void handleSubmitReply(event)} className="flex items-end gap-2">
            <textarea
              value={replyBody}
              onChange={(event) => setReplyBody(event.target.value)}
              rows={2}
              placeholder="Write a reply…"
              aria-label="Reply"
              className="min-h-14 flex-1 resize-y rounded-xl border border-stone-200 px-3 py-2 text-sm leading-relaxed outline-none focus:border-stone-400"
            />
            <button
              type="submit"
              disabled={replySubmitting || !replyBody.trim()}
              className="inline-flex items-center gap-1 rounded-full border-0 bg-transparent px-1 py-2 text-[13px] font-semibold text-violet-700 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Reply
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
