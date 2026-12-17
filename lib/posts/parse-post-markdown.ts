import { postLinkProps } from "@/lib/posts/safe-href";

export type PostInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: PostInline[] }
  | { type: "em"; children: PostInline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: PostInline[] }
  | { type: "br" };

export type PostListItem = { depth: number; children: PostInline[] };

export type PostBlock =
  | { type: "p"; children: PostInline[] }
  | { type: "h"; level: 1 | 2 | 3; children: PostInline[] }
  | { type: "quote"; children: PostBlock[] }
  | { type: "ul"; items: PostListItem[] }
  | { type: "ol"; items: PostListItem[] }
  | { type: "pre"; text: string }
  | { type: "hr" };

/** True when the body has no Markdown structure, so it can keep plain pre-wrap rendering. */
export function postBodyLooksPlain(source: string): boolean {
  if (/^```/m.test(source)) return false;
  if (/^#{1,6}\s+\S/m.test(source)) return false;
  if (/^>\s+\S/m.test(source)) return false;
  if (/^\s*[-*+]\s+\S/m.test(source)) return false;
  if (/^\s*\d{1,3}\.\s+\S/m.test(source)) return false;
  if (/\*\*\S[^*\n]*\S\*\*|\*\*\S\*\*/.test(source)) return false;
  if (/__\S[^_\n]*\S__|__\S__/.test(source)) return false;
  if (/(^|[\s(])\*\S(?:[^*\n]*\S)?\*(?![\w*])/m.test(source)) return false;
  if (/(^|[^\w])_\S[^_\n]*\S_(?!\w)/.test(source)) return false;
  if (/\[[^\]\n]+\]\((?:https?:\/\/|mailto:)/i.test(source)) return false;
  if (/`[^`\n]+`/.test(source)) return false;
  return true;
}

export function parsePostMarkdown(source: string): PostBlock[] {
  const lines = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks: PostBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "pre", text: buf.join("\n") });
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }
    const heading = /^(#{1,6})\s+(\S.*)$/.exec(line);
    if (heading) {
      const level = Math.min(3, heading[1].length) as 1 | 2 | 3;
      blocks.push({ type: "h", level, children: parseInlines(heading[2]) });
      i += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoted.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      const children = parsePostMarkdown(quoted.join("\n"));
      blocks.push({ type: "quote", children: children.length ? children : [{ type: "p", children: [] }] });
      continue;
    }
    if (isUnordered(line)) {
      i = collectList(lines, i, "ul", blocks);
      continue;
    }
    if (isOrdered(line)) {
      i = collectList(lines, i, "ol", blocks);
      continue;
    }
    const para: string[] = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "p", children: joinLines(para) });
  }
  return blocks;
}

function collectList(lines: string[], start: number, kind: "ul" | "ol", blocks: PostBlock[]): number {
  const items: PostListItem[] = [];
  let i = start;
  const matches = kind === "ul" ? isUnordered : isOrdered;
  while (i < lines.length && matches(lines[i])) {
    const line = lines[i];
    const indent = /^\s*/.exec(line)?.[0].length ?? 0;
    const depth = indent >= 2 ? Math.floor(indent / 2) : 0;
    const content = [stripMarker(line, kind)];
    i += 1;
    while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !isUnordered(lines[i]) && !isOrdered(lines[i])) {
      content.push(lines[i].trim());
      i += 1;
    }
    items.push({ depth, children: joinLines(content) });
  }
  if (items.length) blocks.push({ type: kind, items });
  return i;
}

function stripMarker(line: string, kind: "ul" | "ol"): string {
  if (kind === "ol") return line.replace(/^\s*\d{1,3}[.)]\s+/, "");
  return line.replace(/^\s*[-*+]\s+/, "");
}

function isUnordered(line: string): boolean {
  return /^\s*[-*+]\s+\S/.test(line);
}

function isOrdered(line: string): boolean {
  return /^\s*\d{1,3}[.)]\s+\S/.test(line);
}

function isBlockStart(line: string): boolean {
  return line.startsWith("```") || /^#{1,6}\s+\S/.test(line) || /^>\s?/.test(line) || isUnordered(line) || isOrdered(line) || /^---+$/.test(line.trim());
}

function joinLines(lines: string[]): PostInline[] {
  const out: PostInline[] = [];
  lines.forEach((line, index) => {
    if (index > 0) out.push({ type: "br" });
    out.push(...parseInlines(line));
  });
  return out;
}

export function parseInlines(input: string): PostInline[] {
  const text = input;
  const out: PostInline[] = [];
  let buf = "";
  const flush = () => {
    if (!buf) return;
    out.push({ type: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\\" && i + 1 < text.length) {
      buf += text[i + 1];
      i += 2;
      continue;
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1 && !text.slice(i, end).includes("\n")) {
        flush();
        out.push({ type: "code", text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "[") {
      const link = readLink(text, i);
      if (link) {
        const props = postLinkProps(link.href);
        flush();
        if (props) out.push({ type: "link", href: props.href, children: parseInlines(link.label) });
        else out.push(...parseInlines(link.label));
        i = link.end;
        continue;
      }
    }
    const auto = readAutolink(text, i);
    if (auto) {
      const props = postLinkProps(auto.href);
      if (props) {
        flush();
        out.push({ type: "link", href: props.href, children: [{ type: "text", text: auto.href }] });
        i = auto.end;
        continue;
      }
    }
    if (text.startsWith("***", i)) {
      const wrapped = readWrapped(text, i, "***");
      if (wrapped) {
        flush();
        out.push({ type: "strong", children: [{ type: "em", children: parseInlines(wrapped.inner) }] });
        i = wrapped.end;
        continue;
      }
    }
    if (text.startsWith("**", i) || text.startsWith("__", i)) {
      const marker = text.slice(i, i + 2);
      const wrapped = readWrapped(text, i, marker);
      if (wrapped) {
        flush();
        out.push({ type: "strong", children: parseInlines(wrapped.inner) });
        i = wrapped.end;
        continue;
      }
    }
    if (text[i] === "*" && text[i + 1] !== "*" && (i === 0 || text[i - 1] !== "*")) {
      const wrapped = readWrapped(text, i, "*");
      if (wrapped && boundaryBefore(text, i)) {
        flush();
        out.push({ type: "em", children: parseInlines(wrapped.inner) });
        i = wrapped.end;
        continue;
      }
    }
    if (text[i] === "_" && text[i + 1] !== "_" && (i === 0 || text[i - 1] !== "_")) {
      const wrapped = readWrapped(text, i, "_");
      if (wrapped && wordBoundary(text, i, wrapped.end)) {
        flush();
        out.push({ type: "em", children: parseInlines(wrapped.inner) });
        i = wrapped.end;
        continue;
      }
    }
    buf += text[i];
    i += 1;
  }
  flush();
  return out;
}

function readWrapped(text: string, start: number, marker: string): { inner: string; end: number } | null {
  const contentStart = start + marker.length;
  if (contentStart >= text.length || /\s/.test(text[contentStart])) return null;
  const end = text.indexOf(marker, contentStart);
  if (end === -1) return null;
  if (marker === "*" && text[end + 1] === "*") return null;
  if (marker === "_" && text[end + 1] === "_") return null;
  const inner = text.slice(contentStart, end);
  if (!inner || /\s$/.test(inner) || inner.includes("\n")) return null;
  if (marker.length === 1 && inner.includes(marker)) return null;
  return { inner, end: end + marker.length };
}

function readLink(text: string, start: number): { label: string; href: string; end: number } | null {
  if (text[start] !== "[") return null;
  let i = start + 1;
  let label = "";
  while (i < text.length) {
    if (text[i] === "\\" && i + 1 < text.length) {
      label += text[i + 1];
      i += 2;
      continue;
    }
    if (text[i] === "]" || text[i] === "\n" || text[i] === "[") break;
    label += text[i];
    i += 1;
  }
  if (text[i] !== "]" || text[i + 1] !== "(") return null;
  const endParen = text.indexOf(")", i + 2);
  if (endParen === -1) return null;
  const href = text.slice(i + 2, endParen).trim();
  if (!href || /\s/.test(href)) return null;
  return { label, href, end: endParen + 1 };
}

function readAutolink(text: string, start: number): { href: string; end: number } | null {
  if (!text.startsWith("http://", start) && !text.startsWith("https://", start)) return null;
  if (start > 0 && !/[\s(\[]/.test(text[start - 1])) return null;
  let end = start;
  while (end < text.length && !/[\s<>]/.test(text[end])) end += 1;
  let href = text.slice(start, end);
  while (/[.,);:!?]$/.test(href)) {
    href = href.slice(0, -1);
    end -= 1;
  }
  if (href.length <= "http://".length) return null;
  return { href, end };
}

function boundaryBefore(text: string, index: number): boolean {
  if (index === 0) return true;
  return /[\s(\[{\u201c"']/.test(text[index - 1]);
}

function wordBoundary(text: string, start: number, end: number): boolean {
  const before = start === 0 ? "" : text[start - 1];
  const after = end >= text.length ? "" : text[end];
  if (before && /[\w]/.test(before)) return false;
  if (after && /[\w]/.test(after)) return false;
  return true;
}
