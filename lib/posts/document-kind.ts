export type ComposerFileKind = "image" | "pdf" | "docx" | "text" | "legacy-doc" | "unknown";

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|heic|heif|bmp|avif)$/i;

/** Classify a dropped or picked file without reading it. */
export function classifyComposerFile(name: string, mime: string): ComposerFileKind {
  const filename = name.trim().toLowerCase();
  const type = mime.trim().toLowerCase();
  if (type.startsWith("image/") || IMAGE_EXT.test(filename)) return "image";
  if (type === "application/pdf" || filename.endsWith(".pdf")) return "pdf";
  if (
    filename.endsWith(".docx") ||
    type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (filename.endsWith(".doc") || type === "application/msword") return "legacy-doc";
  if (
    filename.endsWith(".md") ||
    filename.endsWith(".markdown") ||
    filename.endsWith(".txt") ||
    type === "text/plain" ||
    type === "text/markdown" ||
    type === "text/x-markdown"
  ) {
    return "text";
  }
  return "unknown";
}

export const DOCUMENT_ACCEPT =
  ".pdf,.docx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown";

export const DOCUMENT_MAX_BYTES = 15 * 1024 * 1024;
