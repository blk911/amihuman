import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { classifyComposerFile, DOCUMENT_MAX_BYTES } from "@/lib/posts/document-kind";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a document to import." }, { status: 400 });
    }
    if (file.size <= 0) {
      return NextResponse.json({ error: "That file is empty." }, { status: 400 });
    }
    if (file.size > DOCUMENT_MAX_BYTES) {
      return NextResponse.json({ error: "That document is too large (max 15 MB)." }, { status: 400 });
    }
    const name = file.name || "document";
    const kind = classifyComposerFile(name, file.type);
    if (kind === "legacy-doc") {
      return NextResponse.json({ error: "Save that Word file as .docx and try again." }, { status: 400 });
    }
    if (kind !== "pdf" && kind !== "docx") {
      return NextResponse.json({ error: "Import a PDF or Word document." }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { importBinaryDocument } = await import("@/lib/posts/import-binary-document");
    const markdown = await importBinaryDocument(bytes, name);
    if (!markdown.trim()) {
      return NextResponse.json({ error: "No readable text was found in that document." }, { status: 422 });
    }
    return NextResponse.json({ markdown });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const message = err instanceof Error && /docx|word file/i.test(err.message) ? err.message : "Couldn't read that document.";
    console.error("[import-document]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
