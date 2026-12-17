import { htmlToMarkdown } from "@/lib/posts/html-to-markdown";
import { parsePostMarkdown, type PostBlock, type PostInline } from "@/lib/posts/parse-post-markdown";

/** HTML the rich-text editor can load from the Markdown stored on a post. */
export function markdownToEditorHtml(markdown: string): string {
  const blocks = parsePostMarkdown(markdown);
  if (!blocks.length) return "<p></p>";
  return blocks.map((block) => renderBlock(block)).join("");
}

/** Markdown written back to the post body. Paragraph breaks are left as the editor stored them. */
export function editorHtmlToMarkdown(html: string): string {
  return htmlToMarkdown(html, { reflow: false });
}

function renderBlock(block: PostBlock): string {
  switch (block.type) {
    case "h":
      return `<h${block.level}>${renderInlines(block.children)}</h${block.level}>`;
    case "quote":
      return `<blockquote>${block.children.map((child) => renderBlock(child)).join("")}</blockquote>`;
    case "ul":
      return `<ul>${block.items.map((item) => `<li><p>${renderInlines(item.children)}</p></li>`).join("")}</ul>`;
    case "ol":
      return `<ol>${block.items.map((item) => `<li><p>${renderInlines(item.children)}</p></li>`).join("")}</ol>`;
    case "pre":
      return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
    case "hr":
      return "<hr>";
    case "p":
      return `<p>${renderInlines(block.children) || "<br>"}</p>`;
    default:
      return "";
  }
}

function renderInlines(nodes: PostInline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return escapeHtml(node.text);
        case "br":
          return "<br>";
        case "code":
          return `<code>${escapeHtml(node.text)}</code>`;
        case "strong":
          return `<strong>${renderInlines(node.children)}</strong>`;
        case "em":
          return `<em>${renderInlines(node.children)}</em>`;
        case "link":
          return `<a href="${escapeHtml(node.href)}">${renderInlines(node.children)}</a>`;
        default:
          return "";
      }
    })
    .join("");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
