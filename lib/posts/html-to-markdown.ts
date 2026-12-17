import { safePostHref } from "@/lib/posts/safe-href";
import { reflowFragmentedParagraphs, unwrapHardWraps } from "@/lib/posts/unwrap-hard-wraps";

type Marks = {
  bold: boolean;
  italic: boolean;
  code: boolean;
  href?: string;
  preserveNewlines: boolean;
};

type TextNode = { type: "text"; text: string };
type El = { type: "el"; tag: string; attrs: Record<string, string>; children: HtmlNode[] };
type HtmlNode = TextNode | El;

const EMPTY_MARKS: Marks = { bold: false, italic: false, code: false, preserveNewlines: false };

const SKIP = new Set([
  "script",
  "style",
  "head",
  "noscript",
  "iframe",
  "object",
  "svg",
  "canvas",
  "button",
  "input",
  "textarea",
  "select",
  "option",
  "template",
  "title",
  "meta",
  "link",
  "video",
  "audio",
  "picture",
  "source",
  "map",
]);

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

const BLOCK = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "center",
  "div",
  "dl",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
  "html",
  "body",
]);

const P_CLOSERS = new Set([
  "p",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "table",
  "tr",
  "pre",
  "hr",
  "section",
  "article",
  "header",
  "footer",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  middot: "·",
  copy: "©",
};

export type HtmlToMarkdownOptions = {
  /**
   * Rejoin visual line wraps that are not real paragraph breaks.
   * Editor serialization turns this off so saving a post does not rewrite its paragraphs.
   */
  reflow?: boolean;
};

/**
 * Convert pasted rich text (Word, Google Docs, webpages, chat) into portable Markdown.
 * Inline colors, fonts, and wrapper tags are dropped. Unsafe link URLs become plain text.
 */
export function htmlToMarkdown(html: string, options?: HtmlToMarkdownOptions): string {
  const reflow = options?.reflow !== false;
  const nodes = parseHtml(html);
  const markdown = convertNodes(nodes, EMPTY_MARKS, reflow);
  const tightened = tightenLists(markdown);
  const shaped = reflow ? reflowFragmentedParagraphs(tightened) : tightened;
  return shaped.replace(/\n{3,}/g, "\n\n").trim();
}

export function htmlHasSemanticFormatting(html: string): boolean {
  return /<\s*\/?\s*(?:p|div|br|h[1-6]|ul|ol|li|blockquote|pre|table|tr|a|b|strong|i|em|span|font)\b/i.test(html);
}

function convertNodes(nodes: HtmlNode[], marks: Marks, reflow = true): string {
  const chunks: string[] = [];
  let inline = "";
  const flushInline = () => {
    const cleaned = cleanupInline(mergeAdjacentMarks(inline));
    inline = "";
    if (!cleaned) return;
    chunks.push(reflow ? unwrapHardWraps(cleaned) : cleaned);
  };

  for (const node of nodes) {
    if (node.type === "text") {
      inline += formatText(node.text, marks, inline);
      continue;
    }
    if (SKIP.has(node.tag)) continue;
    if (node.tag === "br") {
      inline += "\n";
      continue;
    }
    if (node.tag === "hr") {
      flushInline();
      chunks.push("---");
      continue;
    }
    if (!BLOCK.has(node.tag)) {
      if (containsBlock(node.children)) {
        flushInline();
        const nested = convertNodes(node.children, marksFor(node, marks), reflow).trim();
        if (nested) chunks.push(nested);
      } else {
        inline += convertInline(node, marks, reflow);
      }
      continue;
    }
    flushInline();
    const block = convertBlock(node, marks, reflow).trim();
    if (block) chunks.push(block);
  }
  flushInline();
  return chunks.join("\n\n");
}

function convertBlock(el: El, parent: Marks, reflow = true): string {
  const marks = marksFor(el, parent);
  if (/^h[1-6]$/.test(el.tag)) {
    const level = Math.min(3, Number(el.tag[1]));
    const text = cleanupInline(mergeAdjacentMarks(renderInline(el.children, marks, reflow))).replace(/\n+/g, " ").trim();
    return text ? `${"#".repeat(level)} ${text}` : "";
  }
  if (el.tag === "blockquote") {
    const inner = convertNodes(el.children, marks, reflow).trim();
    if (!inner) return "";
    return inner
      .split("\n")
      .map((line) => (line.trim() ? `> ${line}` : ">"))
      .join("\n");
  }
  if (el.tag === "ul" || el.tag === "ol") return renderList(el, el.tag === "ol", "", marks, reflow);
  if (el.tag === "pre") {
    const text = collectRawText(el).replace(/\n$/, "");
    return `\`\`\`\n${text}\n\`\`\``;
  }
  if (el.tag === "hr") return "---";
  if (el.tag === "tr") {
    const cells = el.children.filter((child): child is El => child.type === "el" && (child.tag === "td" || child.tag === "th"));
    return cells
      .map((cell) => convertNodes(cell.children, marks, reflow).trim())
      .filter(Boolean)
      .join(" · ");
  }
  const text = convertNodes(el.children, marks, reflow).trim();
  if (!text) return "";
  return listItemFromParagraph(el, text) ?? text;
}

function renderList(el: El, ordered: boolean, indent: string, parent: Marks, reflow = true): string {
  const items = collectListItems(el);
  const lines: string[] = [];
  let index = 1;
  for (const li of items) {
    const marker = ordered ? `${index}. ` : "- ";
    index += 1;
    const nested = li.children.filter((child): child is El => child.type === "el" && (child.tag === "ul" || child.tag === "ol"));
    const rest = li.children.filter((child) => !(child.type === "el" && (child.tag === "ul" || child.tag === "ol")));
    const text = convertNodes(rest, marksFor(li, parent), reflow)
      .trim()
      .replace(/\n{2,}/g, "\n");
    const parts = text ? text.split("\n") : [""];
    lines.push(indent + marker + parts[0]);
    for (const extra of parts.slice(1)) {
      if (!extra.trim()) continue;
      lines.push(`${indent}${" ".repeat(marker.length)}${extra}`);
    }
    for (const child of nested) {
      const nestedMd = renderList(child, child.tag === "ol", `${indent}  `, marksFor(li, parent), reflow);
      if (nestedMd) lines.push(nestedMd);
    }
  }
  return lines.join("\n");
}

function collectListItems(el: El): El[] {
  const direct = el.children.filter((child): child is El => child.type === "el" && child.tag === "li");
  if (direct.length) return direct;
  const nested: El[] = [];
  for (const child of el.children) {
    if (child.type === "el" && (child.tag === "ul" || child.tag === "ol" || child.tag === "div")) {
      nested.push(...collectListItems(child));
    }
  }
  return nested;
}

function listItemFromParagraph(el: El, text: string): string | null {
  if (text.includes("\n\n")) return null;
  const style = `${el.attrs.style ?? ""} ${el.attrs.class ?? ""}`;
  const first = text.split("\n")[0] ?? "";
  const mso = /mso-list\s*:/i.test(style);
  const bullet = /^(?:[•·●▪◦]\s+|[-*+]\s+)/.test(first);
  const numbered = /^\d{1,3}[.)]\s+/.test(first);
  if (!mso && !bullet && !numbered) return null;
  if (numbered) return text.replace(/^[•·●▪◦]\s+/gm, "");
  const item = text.replace(/^(?:[•·●▪◦]\s+|[-*+]\s+)/, "").replace(/\n(?:[•·●▪◦]\s+|[-*+]\s+)/g, "\n");
  return `- ${item}`;
}

function convertInline(el: El, parent: Marks, reflow = true): string {
  if (el.tag === "img") {
    const alt = el.attrs.alt?.trim();
    return alt ? escapeInline(alt) : "";
  }
  if (el.tag === "code" || el.tag === "kbd" || el.tag === "samp") {
    const raw = collectRawText(el).trim().replace(/`/g, "");
    return raw ? `\`${raw}\`` : "";
  }
  const marks = marksFor(el, parent);
  if (marks.href && marks.href !== parent.href) {
    const inner = cleanupInline(mergeAdjacentMarks(renderInline(el.children, { ...marks, href: undefined }, reflow))).trim();
    if (!inner) return "";
    const href = safePostHref(marks.href);
    return href ? `[${inner}](${href})` : inner;
  }
  return renderInline(el.children, marks, reflow);
}

function renderInline(nodes: HtmlNode[], marks: Marks, reflow = true): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += formatText(node.text, marks, out);
      continue;
    }
    if (SKIP.has(node.tag)) continue;
    if (node.tag === "br") {
      out += "\n";
      continue;
    }
    if (BLOCK.has(node.tag) || containsBlock(node.children)) {
      const block = convertBlock(node, marks, reflow).trim();
      if (block) out += `${out && !out.endsWith("\n") ? "\n" : ""}${block}`;
      continue;
    }
    out += convertInline(node, marks, reflow);
  }
  return out;
}

function formatText(text: string, marks: Marks, bufferBefore: string): string {
  const normalized = normalizeWhitespace(text, marks.preserveNewlines || marks.code);
  if (!normalized) return "";
  if (marks.code) return normalized;
  let escaped = escapeInline(normalized);
  escaped = escapeLineStart(bufferBefore, escaped);
  if (!(marks.bold || marks.italic) || !escaped.trim()) return escaped;
  const lead = /^\s*/.exec(escaped)?.[0] ?? "";
  const trail = /\s*$/.exec(escaped)?.[0] ?? "";
  const core = escaped.trim();
  if (!core) return escaped;
  let wrapped = core;
  if (marks.bold && marks.italic) wrapped = `***${core}***`;
  else if (marks.bold) wrapped = `**${core}**`;
  else if (marks.italic) wrapped = `*${core}*`;
  return lead + wrapped + trail;
}

function marksFor(el: El, parent: Marks): Marks {
  const style = parseStyle(el.attrs.style ?? "");
  const weight = style["font-weight"] ?? "";
  const fontStyle = style["font-style"] ?? "";
  const whiteSpace = style["white-space"] ?? "";
  let bold = parent.bold;
  let italic = parent.italic;
  if (el.tag === "b" || el.tag === "strong") bold = !/^(?:normal|400)$/.test(weight);
  if (el.tag === "i" || el.tag === "em") italic = fontStyle !== "normal";
  if (isBoldWeight(weight)) bold = true;
  if (/^(?:normal|400)$/.test(weight)) bold = false;
  if (fontStyle === "italic" || fontStyle === "oblique") italic = true;
  if (fontStyle === "normal") italic = false;
  const preserveNewlines = parent.preserveNewlines || /^(?:pre|pre-wrap|break-spaces)$/.test(whiteSpace);
  const href = el.tag === "a" && el.attrs.href ? el.attrs.href : parent.href;
  return {
    bold,
    italic,
    code: parent.code || el.tag === "code",
    href,
    preserveNewlines,
  };
}

function containsBlock(nodes: HtmlNode[]): boolean {
  for (const node of nodes) {
    if (node.type === "text") continue;
    if (BLOCK.has(node.tag)) return true;
    if (containsBlock(node.children)) return true;
  }
  return false;
}

function collectRawText(node: HtmlNode): string {
  if (node.type === "text") return node.text;
  if (SKIP.has(node.tag)) return "";
  if (node.tag === "br") return "\n";
  return node.children.map(collectRawText).join("");
}

function normalizeWhitespace(text: string, preserveNewlines: boolean): string {
  const cleaned = text.replace(/\u00a0/g, " ");
  if (preserveNewlines) return cleaned.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/[ \t\f\v]+/g, " ");
  return cleaned.replace(/[ \t\r\n\f\v]+/g, " ");
}

function escapeInline(text: string): string {
  return text.replace(/[\\`*_{}\[\]|]/g, (ch) => `\\${ch}`);
}

function escapeLineStart(bufferBefore: string, text: string): string {
  const atLineStart = bufferBefore === "" || bufferBefore.endsWith("\n");
  if (!atLineStart) return text;
  return text.replace(/^(\s*)([#>])/, "$1\\$2");
}

function cleanupInline(text: string): string {
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function mergeAdjacentMarks(text: string): string {
  let current = text;
  let previous = "";
  while (current !== previous) {
    previous = current;
    current = current
      .replace(/\*\*\*([^*\n]+)\*\*\*(\s+)\*\*\*([^*\n]+)\*\*\*/g, "***$1$2$3***")
      .replace(/\*\*([^*\n]+)\*\*(\s*)\*\*([^*\n]+)\*\*/g, "**$1$2$3**")
      .replace(/(^|[\s(])\*([^*\n]+)\*(\s+)\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1*$2$3$4*");
  }
  return current;
}

function tightenLists(markdown: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() === "") {
      const prev = lastNonEmpty(out);
      const next = nextNonEmpty(lines, i);
      if (prev && next && sameListKind(prev, next)) continue;
    }
    out.push(lines[i]);
  }
  return out.join("\n").trim();
}

function lastNonEmpty(lines: string[]): string | undefined {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].trim()) return lines[i];
  }
  return undefined;
}

function nextNonEmpty(lines: string[], from: number): string | undefined {
  for (let i = from + 1; i < lines.length; i += 1) {
    if (lines[i].trim()) return lines[i];
  }
  return undefined;
}

function sameListKind(a: string, b: string): boolean {
  const ul = /^\s*[-*+]\s+\S/;
  const ol = /^\s*\d{1,3}\.\s+\S/;
  return (ul.test(a) && ul.test(b)) || (ol.test(a) && ol.test(b));
}

function parseStyle(style: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of style.split(";")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim().toLowerCase();
    if (key) out[key] = value;
  }
  return out;
}

function isBoldWeight(weight: string): boolean {
  if (!weight) return false;
  if (weight === "bold" || weight === "bolder") return true;
  const numeric = Number(weight);
  return Number.isFinite(numeric) && numeric >= 600;
}

function parseHtml(html: string): HtmlNode[] {
  const root: El = { type: "el", tag: "document", attrs: {}, children: [] };
  const stack: El[] = [root];
  const s = html;
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("<!--", i)) {
      const end = s.indexOf("-->", i + 4);
      i = end === -1 ? s.length : end + 3;
      continue;
    }
    if (s[i] === "<") {
      if (s.startsWith("<!", i) || s.startsWith("<?", i)) {
        const end = s.indexOf(">", i + 2);
        i = end === -1 ? s.length : end + 1;
        continue;
      }
      const isClose = s[i + 1] === "/";
      const nameStart = i + (isClose ? 2 : 1);
      let j = nameStart;
      while (j < s.length && /[A-Za-z0-9:-]/.test(s[j])) j += 1;
      if (j === nameStart) {
        stack[stack.length - 1].children.push({ type: "text", text: "<" });
        i += 1;
        continue;
      }
      const tag = s.slice(nameStart, j).toLowerCase();
      if (!isClose && (tag === "script" || tag === "style")) {
        const close = new RegExp(`</${tag}\\s*>`, "i");
        const match = close.exec(s.slice(j));
        i = match ? j + match.index + match[0].length : s.length;
        continue;
      }
      const parsed = readTagTail(s, j);
      i = parsed.next;
      if (isClose) {
        for (let si = stack.length - 1; si > 0; si -= 1) {
          if (stack[si].tag === tag) {
            stack.length = si;
            break;
          }
        }
        continue;
      }
      while (stack.length > 1 && stack[stack.length - 1].tag === "p" && P_CLOSERS.has(tag)) stack.pop();
      if (tag === "li") {
        while (stack.length > 1 && stack[stack.length - 1].tag === "li") stack.pop();
      }
      const el: El = { type: "el", tag, attrs: parsed.attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      if (!parsed.selfClose && !VOID.has(tag)) stack.push(el);
      continue;
    }
    const next = s.indexOf("<", i);
    const raw = next === -1 ? s.slice(i) : s.slice(i, next);
    stack[stack.length - 1].children.push({ type: "text", text: decodeEntities(raw) });
    i = next === -1 ? s.length : next;
  }
  return root.children;
}

function readTagTail(s: string, start: number): { next: number; attrs: Record<string, string>; selfClose: boolean } {
  const attrs: Record<string, string> = {};
  let k = start;
  while (k < s.length && s[k] !== ">") {
    if (s[k] === "/" && s[k + 1] === ">") break;
    if (/\s/.test(s[k])) {
      k += 1;
      continue;
    }
    const nameStart = k;
    while (k < s.length && /[^\s=>/]/.test(s[k])) k += 1;
    const name = s.slice(nameStart, k).toLowerCase();
    while (k < s.length && /\s/.test(s[k])) k += 1;
    let value = "";
    if (s[k] === "=") {
      k += 1;
      while (k < s.length && /\s/.test(s[k])) k += 1;
      if (s[k] === '"' || s[k] === "'") {
        const quote = s[k];
        k += 1;
        const valueStart = k;
        while (k < s.length && s[k] !== quote) k += 1;
        value = s.slice(valueStart, k);
        if (s[k] === quote) k += 1;
      } else {
        const valueStart = k;
        while (k < s.length && /[^\s>]/.test(s[k])) k += 1;
        value = s.slice(valueStart, k);
      }
    }
    if (name) attrs[name] = decodeEntities(value);
  }
  const selfClose = s[k] === "/";
  if (s[k] === "/") k += 1;
  if (s[k] === ">") k += 1;
  return { next: k, attrs, selfClose };
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, (full, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return full;
      try {
        return String.fromCodePoint(code);
      } catch {
        return full;
      }
    }
    return NAMED_ENTITIES[body] ?? full;
  });
}
