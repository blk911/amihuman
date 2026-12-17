import mammoth from "mammoth";
import { htmlToMarkdown } from "@/lib/posts/html-to-markdown";

const STYLE_MAP = [
  "p[style-name='Quote'] => blockquote:fresh",
  "p[style-name='Quotes'] => blockquote:fresh",
  "p[style-name='Intense Quote'] => blockquote:fresh",
  "p[style-name='IntenseQuote'] => blockquote:fresh",
  "p[style-name='Block Quote'] => blockquote:fresh",
  "p[style-name='BlockQuote'] => blockquote:fresh",
];

/**
 * Word documents become the same portable Markdown the composer stores.
 * Headings, emphasis, quotes, lists, and paragraphs come from the document styles.
 */
export async function extractDocxMarkdown(data: Uint8Array): Promise<string> {
  const result = await mammoth.convertToHtml(
    { buffer: Buffer.from(data) },
    {
      styleMap: STYLE_MAP,
      ignoreEmptyParagraphs: true,
    },
  );
  return htmlToMarkdown(result.value, { reflow: false });
}
