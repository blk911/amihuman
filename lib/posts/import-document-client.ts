import { classifyComposerFile, DOCUMENT_MAX_BYTES } from "@/lib/posts/document-kind";
import { importPlainDocument } from "@/lib/posts/import-plain-document";

export type ComposerImport =
  | { kind: "image"; file: File }
  | { kind: "markdown"; markdown: string; name: string };

/** Read dropped files in the browser. Photos stay local. PDF and Word go through the import route. */
export async function importComposerFiles(files: Iterable<File>): Promise<ComposerImport[]> {
  const imports: ComposerImport[] = [];
  for (const file of Array.from(files)) {
    const kind = classifyComposerFile(file.name, file.type);
    if (kind === "image") {
      imports.push({ kind: "image", file });
      continue;
    }
    if (kind === "unknown") throw new Error("Drop a photo, PDF, Word document, Markdown, or text file.");
    if (kind === "legacy-doc") throw new Error("Save that Word file as .docx and try again.");
    if (file.size > DOCUMENT_MAX_BYTES) throw new Error("That document is too large (max 15 MB).");
    if (kind === "text") {
      const markdown = importPlainDocument(await file.text());
      if (!markdown.trim()) throw new Error("No readable text was found in that file.");
      imports.push({ kind: "markdown", markdown, name: file.name });
      continue;
    }
    imports.push({ kind: "markdown", markdown: await importBinaryViaApi(file), name: file.name });
  }
  return imports;
}

async function importBinaryViaApi(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/posts/import-document", { method: "POST", body });
  const raw = await response.text();
  let payload: { markdown?: string; error?: string } = {};
  if (raw) {
    try {
      payload = JSON.parse(raw) as typeof payload;
    } catch {
      payload = {};
    }
  }
  if (!response.ok) {
    throw new Error(payload.error?.trim() || "Couldn't read that document.");
  }
  const markdown = payload.markdown?.trim() ?? "";
  if (!markdown) throw new Error("No readable text was found in that document.");
  return markdown;
}
