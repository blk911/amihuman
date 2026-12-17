import { unwrapHardWraps } from "@/lib/posts/unwrap-hard-wraps";

/**
 * Markdown and text files. Hard-wrapped prose is rejoined; blank lines, headings,
 * and list items stay apart.
 */
export function importPlainDocument(text: string): string {
  return unwrapHardWraps(text);
}
