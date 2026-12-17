import { classifyComposerFile } from "@/lib/posts/document-kind";
import { extractDocxMarkdown } from "@/lib/posts/extract-docx";
import { extractPdfMarkdown } from "@/lib/posts/extract-pdf";

export async function importBinaryDocument(data: Uint8Array, filename: string): Promise<string> {
  const kind = classifyComposerFile(filename, "");
  if (kind === "pdf") return extractPdfMarkdown(data);
  if (kind === "docx") return extractDocxMarkdown(data);
  if (kind === "legacy-doc") throw new Error("Save that Word file as .docx and try again.");
  throw new Error("That file isn't a PDF or Word document.");
}
