"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Image as ImageIcon, X } from "lucide-react";
import { MarkdownComposerField, type MarkdownComposerHandle } from "@/components/posts/MarkdownComposerField";
import { DOCUMENT_ACCEPT } from "@/lib/posts/document-kind";
import { importComposerFiles } from "@/lib/posts/import-document-client";
import { POST_PHOTO_ACCEPT, POST_PHOTO_MAX_BYTES, prepareComposerPhoto } from "@/lib/posts/compress-post-photo";
import { preparePostMediaForSubmit } from "@/lib/posts/upload-post-media-client";
import { DASHBOARD } from "@/lib/product/communication-copy";

type SpaceOption = { id: string; kind: "BUSINESS" | "CLUB" | "CHURCH"; name: string | null };

type Member = { id: string; firstName: string; lastName: string };

const SCOPES = ["FAMILY", "BUSINESS", "CLUB", "CHURCH", "PRIVATE"] as const;

type Scope = (typeof SCOPES)[number];

export function DashboardPostComposer({
  composerSpaces,
  onRequestClose,
  onPostedSuccessfully,
}: {
  composerSpaces: SpaceOption[];
  /** When set, shows a Close control to dismiss the composer (e.g. collapsed dashboard panel). */
  onRequestClose?: () => void;
  /** Called after a successful create post (e.g. collapse composer on dashboard). */
  onPostedSuccessfully?: () => void;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("FAMILY");
  const [spaceId, setSpaceId] = useState("");
  const [visibleTo, setVisibleTo] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<MarkdownComposerHandle>(null);
  const dragDepth = useRef(0);

  useEffect(() => {
    fetch("/api/members")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.members)) setMembers(data.members);
      })
      .catch(() => {});
  }, []);

  const spacesForScope = useMemo(
    () => composerSpaces.filter((s) => s.kind === scope),
    [composerSpaces, scope],
  );

  useEffect(() => {
    if (scope !== "BUSINESS" && scope !== "CLUB" && scope !== "CHURCH") {
      setSpaceId("");
      return;
    }
    const first = composerSpaces.find((s) => s.kind === scope);
    setSpaceId((prev) => {
      if (prev && composerSpaces.some((s) => s.id === prev && s.kind === scope)) return prev;
      return first?.id ?? "";
    });
  }, [scope, composerSpaces]);

  useEffect(() => {
    if (scope !== "PRIVATE") setVisibleTo([]);
  }, [scope]);

  const clearImage = () => {
    setImageFile(null);
    setPreviewFailed(false);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const handleImageSelect = (file: File) => {
    setError("");
    void (async () => {
      const r = await prepareComposerPhoto(file);
      if (!r.ok) {
        setError(r.error);
        clearImage();
        return;
      }
      setPreviewFailed(false);
      setImageFile(r.file);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImagePreview(URL.createObjectURL(r.file));
    })();
  };

  const acceptFiles = async (files: Iterable<File>) => {
    const list = Array.from(files);
    if (!list.length) return;
    setImporting(true);
    setError("");
    try {
      const imported = await importComposerFiles(list);
      for (const item of imported) {
        if (item.kind === "image") handleImageSelect(item.file);
        else composerRef.current?.insertMarkdown(item.markdown);
      }
      composerRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that document.");
    } finally {
      setImporting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text && !imageFile && !imageUrl.trim()) return;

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
        const fd = new FormData();
        fd.append("body", text);
        fd.append("scope", scope);
        if (scope === "BUSINESS" || scope === "CLUB" || scope === "CHURCH") {
          if (spaceId) fd.append("spaceId", spaceId);
        }
        fd.append("image", multipartFile);
        if (resolvedImageUrl) fd.append("imageUrl", resolvedImageUrl);
        if (scope === "PRIVATE" && visibleTo.length > 0) {
          fd.append("visibleTo", JSON.stringify(visibleTo));
        }
        res = await fetch("/api/profile/posts", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/profile/posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: text,
            scope,
            ...(scope === "BUSINESS" || scope === "CLUB" || scope === "CHURCH"
              ? spaceId
                ? { spaceId }
                : {}
              : {}),
            imageUrl: resolvedImageUrl,
            ...(scope === "PRIVATE" && visibleTo.length > 0 ? { visibleTo } : {}),
          }),
        });
      }

      const raw = await res.text();
      let data: { error?: string; code?: string } = {};
      if (raw) {
        try {
          data = JSON.parse(raw) as typeof data;
        } catch {
          /* non-JSON (e.g. HTML error page) */
        }
      }

      if (!res.ok) {
        if (res.status === 413) {
          setError(`That photo is too large for the server (max ${POST_PHOTO_MAX_BYTES / (1024 * 1024)} MB).`);
          return;
        }
        if (data?.code === "NOT_ALLOWED_FOR_SCOPE") {
          setError("You don't have access to post in that space.");
        } else if (typeof data?.error === "string" && data.error.trim()) {
          setError(data.error);
        } else {
          setError(`Could not create post (${res.status}).`);
        }
        return;
      }

      setBody("");
      setImageUrl("");
      setVisibleTo([]);
      clearImage();
      onPostedSuccessfully?.();
      router.refresh();
    } catch {
      setError("Network error — check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const labStyle: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    color: "#78716c",
    display: "block",
    marginBottom: 4,
  };
  const attachButtonStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "7px 12px",
    borderRadius: 8,
    border: "1px solid #d6d3d1",
    background: "#fff",
    fontSize: 12,
    fontWeight: 600,
    color: "#44403c",
    cursor: "pointer",
  };

  return (
    <form
      onSubmit={handleSubmit}
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragOver(true);
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragOver(false);
      }}
      onDrop={(event) => {
        if (event.defaultPrevented) return;
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragOver(false);
        void acceptFiles(event.dataTransfer.files);
      }}
      style={{
        marginBottom: 14,
        padding: "12px 14px",
        borderRadius: 10,
        border: dragOver ? "1px dashed #a8a29e" : "1px solid #e7e5e4",
        background: dragOver ? "#f5f5f4" : "#fafaf9",
        boxShadow: dragOver ? "inset 0 0 0 1px #e7e5e4" : undefined,
      }}
    >
      {onRequestClose ? (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
          <button
            type="button"
            onClick={onRequestClose}
            style={{
              background: "none",
              border: "none",
              padding: "4px 8px",
              fontSize: 12,
              fontWeight: 600,
              color: "#78716c",
              cursor: "pointer",
              borderRadius: 6,
            }}
          >
            Close
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          style={{
            marginBottom: 10,
            padding: "8px 10px",
            borderRadius: 8,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: 12,
          }}
        >
          {error}
        </div>
      ) : null}

      <label style={labStyle}>What&apos;s on your mind?</label>
      <MarkdownComposerField
        ref={composerRef}
        value={body}
        onChange={setBody}
        rows={8}
        ariaLabel="What's on your mind?"
        placeholder={DASHBOARD.postComposerPlaceholder}
        wrapperClassName="mb-2.5"
        onPasteFiles={(files) => void acceptFiles(files)}
        style={{
          width: "100%",
          boxSizing: "border-box",
          resize: "vertical",
          minHeight: 160,
          borderRadius: 8,
          border: "1px solid #d6d3d1",
          padding: "8px 10px",
          fontSize: 14,
          lineHeight: 1.55,
          fontFamily: "inherit",
        }}
      />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 10, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 180px", minWidth: 0 }}>
          <label style={labStyle} htmlFor="post-audience">
            Who can see this
          </label>
          <select
            id="post-audience"
            value={scope}
            onChange={(ev) => setScope(ev.target.value as Scope)}
            aria-describedby="post-audience-hint"
            style={{
              width: "100%",
              borderRadius: 8,
              border: "1px solid #d6d3d1",
              padding: "7px 8px",
              fontSize: 12,
              background: "#fff",
            }}
          >
            <option value="FAMILY">Everyone</option>
            <option value="PRIVATE">Private</option>
            <option value="BUSINESS">Business space</option>
            <option value="CLUB">Club space</option>
            <option value="CHURCH">Church space</option>
          </select>
          <p id="post-audience-hint" style={{ margin: "4px 0 0", fontSize: 11, color: "#78716c", lineHeight: 1.4 }}>
            {scope === "FAMILY"
              ? "Everyone — visible to all verified members on the network."
              : scope === "PRIVATE"
                ? "Private — only you and the people you choose."
                : "Space — members of the selected space."}
          </p>
        </div>

        {(scope === "BUSINESS" || scope === "CLUB" || scope === "CHURCH") && (
          <div style={{ flex: "1 1 160px", minWidth: 0 }}>
            <label style={labStyle}>Space</label>
            <select
              value={spaceId}
              onChange={(ev) => setSpaceId(ev.target.value)}
              style={{
                width: "100%",
                borderRadius: 8,
                border: "1px solid #d6d3d1",
                padding: "7px 8px",
                fontSize: 12,
                background: "#fff",
              }}
            >
              {spacesForScope.length === 0 ? (
                <option value="">No spaces — ask an admin</option>
              ) : (
                spacesForScope.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name?.trim() || `${s.kind} space`}
                  </option>
                ))
              )}
            </select>
          </div>
        )}
      </div>

      {scope === "PRIVATE" && members.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <label style={labStyle}>Share with (optional)</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {members.map((m) => {
              const on = visibleTo.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setVisibleTo((prev) => (on ? prev.filter((id) => id !== m.id) : [...prev, m.id]))
                  }
                  style={{
                    borderRadius: 999,
                    padding: "4px 10px",
                    fontSize: 11,
                    fontWeight: 600,
                    border: `1px solid ${on ? "#1c1917" : "#d6d3d1"}`,
                    background: on ? "#1c1917" : "#fff",
                    color: on ? "#fff" : "#44403c",
                    cursor: "pointer",
                  }}
                >
                  {m.firstName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <label style={labStyle}>Image URL (optional)</label>
      <input
        value={imageUrl}
        onChange={(ev) => setImageUrl(ev.target.value)}
        placeholder="https://…"
        style={{
          width: "100%",
          boxSizing: "border-box",
          borderRadius: 8,
          border: "1px solid #d6d3d1",
          padding: "7px 10px",
          fontSize: 12,
          marginBottom: 10,
        }}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {imagePreview ? (
            <div style={{ position: "relative", width: 120, height: 120, borderRadius: 14, overflow: "hidden", background: "#f5f5f4" }}>
              {imageFile?.type.startsWith("video/") ? (
                <video
                  src={imagePreview}
                  muted
                  playsInline
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : previewFailed ? (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  title="Preview not supported in this browser; upload may still work"
                >
                  <ImageIcon style={{ width: 20, height: 20, color: "#78716c" }} />
                </div>
              ) : (
                <img
                  src={imagePreview}
                  alt=""
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  onError={() => setPreviewFailed(true)}
                />
              )}
              <button
                type="button"
                onClick={clearImage}
                style={{
                  position: "absolute",
                  top: 2,
                  right: 2,
                  width: 18,
                  height: 18,
                  borderRadius: 999,
                  border: "none",
                  background: "rgba(0,0,0,0.55)",
                  color: "#fff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 0,
                }}
              >
                <X style={{ width: 10, height: 10 }} />
              </button>
            </div>
          ) : null}
          <input
            ref={imageInputRef}
            id="dashboard-post-photo"
            type="file"
            accept={POST_PHOTO_ACCEPT}
            style={{ position: "absolute", left: "-9999px", opacity: 0, width: "1px", height: "1px" }}
            onChange={(ev) => ev.target.files?.[0] && handleImageSelect(ev.target.files[0])}
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            style={attachButtonStyle}
          >
            <ImageIcon style={{ width: 14, height: 14 }} />
            Add photo
          </button>
          <input
            ref={docInputRef}
            id="dashboard-post-document"
            type="file"
            accept={DOCUMENT_ACCEPT}
            style={{ position: "absolute", left: "-9999px", opacity: 0, width: "1px", height: "1px" }}
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = "";
              if (file) void acceptFiles([file]);
            }}
          />
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            disabled={importing}
            aria-label="Import document"
            style={{ ...attachButtonStyle, opacity: importing ? 0.6 : 1 }}
          >
            <FileText style={{ width: 14, height: 14 }} />
            {importing ? "Importing…" : "Import doc"}
          </button>
          <span style={{ fontSize: 10, color: "#a8a29e", flex: "1 1 180px" }}>
            Photo, PDF, Word, Markdown, or text
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting || importing || (!body.trim() && !imageFile && !imageUrl.trim())}
          style={{
            padding: "8px 18px",
            borderRadius: 8,
            border: "none",
            background: submitting || importing || (!body.trim() && !imageFile && !imageUrl.trim()) ? "#d6d3d1" : "#1c1917",
            color: "#fff",
            fontSize: 13,
            fontWeight: 700,
            cursor: submitting || importing || (!body.trim() && !imageFile && !imageUrl.trim()) ? "not-allowed" : "pointer",
          }}
        >
          {submitting ? "Posting…" : "Post"}
        </button>
      </div>
    </form>
  );
}
