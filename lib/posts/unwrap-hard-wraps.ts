import { isAllCapsHeader, isListItemLine, isStructuralMarkdownLine, looksLikeShortTitle } from "@/lib/posts/text-lines";

/**
 * Rejoin PDF / plaintext hard wraps that break a sentence in the middle,
 * while keeping real paragraph breaks, titles, all-caps subheaders, and lists.
 */
export function unwrapHardWraps(input: string): string {
  const text = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!text.trim()) return "";
  const parts = splitCodeFences(text);
  return parts
    .map((part) => (part.fenced ? part.text.replace(/^\n+|\n+$/g, "") : unwrapProse(part.text)))
    .filter((part) => part.length > 0)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Merge HTML block fragments that are really one paragraph broken on visual lines.
 * Finished sentences and real paragraph breaks stay apart.
 */
export function reflowFragmentedParagraphs(markdown: string): string {
  const parts = markdown.split(/\n{2,}/);
  const merged: string[] = [];
  for (const part of parts) {
    const block = part.trim();
    if (!block) continue;
    const prev = merged[merged.length - 1];
    if (prev && shouldMergeParagraphFragments(prev, block)) {
      merged[merged.length - 1] = joinWrappedLines(prev, block);
    } else {
      merged.push(block);
    }
  }
  return merged.join("\n\n");
}

export function joinWrappedLines(left: string, right: string): string {
  const a = left.replace(/[ \t]+$/g, "");
  const b = right.replace(/^[ \t]+/g, "");
  if (!a) return b;
  if (!b) return a;
  if (/\u00ad$/.test(a)) return a.replace(/\u00ad$/, "") + b;
  if (/[A-Za-z][-‐‑]$/.test(a) && /^[a-z]/.test(b)) return a.slice(0, -1) + b;
  if (/[—–]$/.test(a)) return a + b;
  return `${a} ${b}`;
}

function splitCodeFences(text: string): Array<{ fenced: boolean; text: string }> {
  const lines = text.split("\n");
  const parts: Array<{ fenced: boolean; text: string }> = [];
  let buf: string[] = [];
  let fenced = false;
  const flush = () => {
    if (!buf.length) return;
    parts.push({ fenced, text: buf.join("\n") });
    buf = [];
  };
  for (const line of lines) {
    if (line.startsWith("```")) {
      if (!fenced) {
        flush();
        fenced = true;
        buf.push(line);
      } else {
        buf.push(line);
        flush();
        fenced = false;
      }
      continue;
    }
    buf.push(line);
  }
  flush();
  return parts;
}

function unwrapProse(input: string): string {
  const lines = input.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim() === "") {
      if (out.length && out[out.length - 1] !== "") out.push("");
      i += 1;
      continue;
    }
    const block: string[] = [];
    while (i < lines.length && lines[i].trim() !== "") {
      block.push(lines[i].replace(/[ \t]+$/g, ""));
      i += 1;
    }
    out.push(...joinBlock(block));
  }
  while (out.length && out[0] === "") out.shift();
  while (out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

function joinBlock(lines: string[]): string[] {
  const widths = lines.map((line) => line.trim().length);
  const max = widths.reduce((best, width) => Math.max(best, width), 0);
  const wrapWidth = max >= 56 ? max : Number.POSITIVE_INFINITY;
  const result: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    const next = lines[i + 1]?.trim();

    if (isListItemLine(trimmed)) {
      let item = trimmed;
      i += 1;
      while (i < lines.length) {
        const raw = lines[i];
        const nt = raw.trim();
        if (isListItemLine(nt) || isAllCapsHeader(nt) || looksLikeShortTitle(nt)) break;
        const indented = /^\s{2,}\S/.test(raw);
        const continues =
          indented ||
          /^[a-z(“"']/.test(nt) ||
          isFullLine(item, wrapWidth) ||
          /[,:;]$/.test(item) ||
          /[-‐‑—–]$/.test(item);
        if (!continues) break;
        item = joinWrappedLines(item, nt);
        i += 1;
      }
      result.push(item);
      continue;
    }

    if (isAllCapsHeader(trimmed) || (next && looksLikeShortTitle(trimmed, next) && !shouldJoinProse(trimmed, next, wrapWidth))) {
      result.push(trimmed);
      i += 1;
      continue;
    }

    let buf = trimmed;
    i += 1;
    while (i < lines.length) {
      const nt = lines[i].trim();
      if (isListItemLine(nt) || isAllCapsHeader(nt)) break;
      if (looksLikeShortTitle(nt) && !/^[a-z]/.test(nt)) break;
      if (!shouldJoinProse(buf, nt, wrapWidth)) break;
      buf = joinWrappedLines(buf, nt);
      i += 1;
    }
    result.push(buf);
  }
  return result;
}

function isFullLine(line: string, wrapWidth: number): boolean {
  if (!Number.isFinite(wrapWidth)) return false;
  return line.trim().length >= wrapWidth - 8;
}

function shouldJoinProse(current: string, next: string, wrapWidth: number): boolean {
  const a = current.trim();
  const b = next.trim();
  if (!a || !b) return false;
  if (isListItemLine(b) || isAllCapsHeader(a) || isAllCapsHeader(b)) return false;
  if (looksLikeShortTitle(a, b) || (looksLikeShortTitle(b) && !/^[a-z]/.test(b))) return false;
  if (/^[a-z(]/.test(b) || /^[“"'][a-z]/.test(b)) {
    if (isFullLine(a, wrapWidth) || a.length >= 48 || /[,:;–—-]$/.test(a)) return true;
    if (a.length >= 32 && !/[.!?]["')\]]*$/.test(a)) return true;
    return false;
  }
  if (/[,:;]["')”’\]]*$/.test(a)) return true;
  if (/[-‐‑]$/.test(a) && /^[a-z]/.test(b)) return true;
  if (/[—–]$/.test(a)) return true;
  if (isFullLine(a, wrapWidth) && !looksLikeShortTitle(b)) return true;
  return false;
}

function shouldMergeParagraphFragments(prev: string, next: string): boolean {
  const a = prev.trim();
  const b = next.trim();
  if (!a || !b) return false;
  if (a.includes("\n") || b.includes("\n")) return false;
  if (isStructuralMarkdownLine(a) || isStructuralMarkdownLine(b)) return false;
  if (isAllCapsHeader(a) || isAllCapsHeader(b)) return false;
  if (looksLikeShortTitle(a, b) || looksLikeShortTitle(b)) return false;
  if (/^[a-z(]/.test(b) || /^[“"'][a-z]/.test(b)) {
    if (/[.!?]["')”’\]]*$/.test(a)) return false;
    return true;
  }
  if (/[,:;]["')”’\]]*$/.test(a)) return true;
  if (/[-‐‑]$/.test(a) && /^[a-z]/.test(b)) return true;
  if (/[—–]$/.test(a)) return true;
  if (a.length >= 64 && !/[.!?]["')”’\]]*$/.test(a)) return true;
  return false;
}
