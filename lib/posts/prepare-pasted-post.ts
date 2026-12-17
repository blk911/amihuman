import { htmlHasSemanticFormatting, htmlToMarkdown } from "@/lib/posts/html-to-markdown";
import { unwrapHardWraps } from "@/lib/posts/unwrap-hard-wraps";

export function preparePastedPost(input: { html?: string | null; plain?: string | null }): string {
  const html = input.html ?? "";
  const plain = (input.plain ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (html && htmlHasSemanticFormatting(html)) {
    const markdown = htmlToMarkdown(html);
    if (markdown.trim()) return markdown;
  }
  return unwrapHardWraps(plain);
}
