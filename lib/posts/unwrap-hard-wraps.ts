import {
  followingContinuesSentence,
  isAllCapsHeader,
  isListItemLine,
  isMostlyAllCaps,
  isStructuralMarkdownLine,
  looksLikeStandaloneHeading,
} from "@/lib/posts/text-lines";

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
  return renderUnwrapped(out);
}

/** Separate rebuilt paragraphs with a blank line. List items keep a single newline. */
function renderUnwrapped(parts: string[]): string {
  const groups: string[][] = [];
  let current: string[] = [];
  const flush = () => {
    if (!current.length) return;
    groups.push(current);
    current = [];
  };
  for (const part of parts) {
    if (part === "") {
      flush();
      continue;
    }
    current.push(part);
  }
  flush();
  return groups.map((group) => joinParagraphs(group)).join("\n\n");
}

function joinParagraphs(lines: string[]): string {
  let out = "";
  for (const line of lines) {
    if (!out) {
      out = line;
      continue;
    }
    const prevLine = out.split("\n").pop() ?? "";
    const glue = sameList(prevLine, line) ? "\n" : "\n\n";
    out += glue + line;
  }
  return out;
}

function sameList(a: string, b: string): boolean {
  if (!isListItemLine(a) || !isListItemLine(b)) return false;
  const ordered = /^\s*\d{1,3}[.)]\s+/;
  return ordered.test(a) === ordered.test(b);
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
      let lastPhysical = trimmed;
      i += 1;
      while (i < lines.length) {
        const raw = lines[i];
        const nt = raw.trim();
        if (isListItemLine(nt) || isAllCapsHeader(nt) || isMostlyAllCaps(nt) || looksLikeStandaloneHeading(nt)) break;
        const indented = /^\s{2,}\S/.test(raw);
        const continues =
          indented ||
          followingContinuesSentence(nt) ||
          (isFullLine(lastPhysical, wrapWidth) && !endsSentence(lastPhysical)) ||
          /[,:;]$/.test(lastPhysical) ||
          /[-‐‑—–]$/.test(lastPhysical);
        if (!continues) break;
        item = joinWrappedLines(item, nt);
        lastPhysical = nt;
        i += 1;
      }
      result.push(item);
      continue;
    }

    if (isAllCapsHeader(trimmed) || isMostlyAllCaps(trimmed)) {
      let header = trimmed;
      i += 1;
      while (i < lines.length) {
        const nt = lines[i].trim();
        if (!isAllCapsHeader(nt) && !isMostlyAllCaps(nt) && !/^\d{2,4}$/.test(nt)) break;
        header = `${header} ${nt}`;
        i += 1;
      }
      result.push(header.replace(/\s+/g, " ").trim());
      continue;
    }

    if (next && looksLikeStandaloneHeading(trimmed, next) && !shouldJoinProse(trimmed, next, wrapWidth)) {
      result.push(trimmed);
      i += 1;
      continue;
    }

    let buf = trimmed;
    let lastPhysical = trimmed;
    i += 1;
    while (i < lines.length) {
      const nt = lines[i].trim();
      if (isListItemLine(nt) || isAllCapsHeader(nt) || isMostlyAllCaps(nt)) break;
      if (looksLikeStandaloneHeading(nt) && !followingContinuesSentence(nt)) break;
      if (!shouldJoinProse(lastPhysical, nt, wrapWidth)) break;
      buf = joinWrappedLines(buf, nt);
      lastPhysical = nt;
      i += 1;
    }
    result.push(buf);
  }
  return result;
}

function endsSentence(line: string): boolean {
  return /[.!?]["')”’\]]*$/.test(line.trim());
}

function isFullLine(line: string, wrapWidth: number): boolean {
  if (!Number.isFinite(wrapWidth)) return false;
  return line.trim().length >= wrapWidth - 8;
}

function shouldJoinProse(currentLine: string, next: string, wrapWidth: number): boolean {
  const a = currentLine.trim();
  const b = next.trim();
  if (!a || !b) return false;
  if (isListItemLine(b) || isAllCapsHeader(a) || isAllCapsHeader(b) || isMostlyAllCaps(a) || isMostlyAllCaps(b)) return false;
  if (looksLikeStandaloneHeading(a, b) || (looksLikeStandaloneHeading(b) && !followingContinuesSentence(b))) return false;
  // A short line that already finished its sentence is a paragraph end. PDF viewers
  // separate those with a single newline, the same mark they use for a visual wrap.
  if (endsSentence(a) && isNoticeablyShorter(a, wrapWidth)) return false;
  // A finished sentence followed by a capital is a new paragraph or a heading.
  // Mid-sentence wraps still join: the next line starts with a lowercase letter.
  if (endsSentence(a) && !followingContinuesSentence(b)) return false;
  if (/[,:;]["')”’\]]*$/.test(a)) return true;
  if (/[-‐‑]$/.test(a) && /^[a-z]/.test(b)) return true;
  if (/[—–]$/.test(a)) return true;
  if (followingContinuesSentence(b)) {
    if (isFullLine(a, wrapWidth) || a.length >= 40 || /[,:;–—-]$/.test(a)) return true;
    if (a.length >= 24 && !endsSentence(a)) return true;
    return false;
  }
  if (!endsSentence(a) && isFullLine(a, wrapWidth)) return true;
  return false;
}

function isNoticeablyShorter(line: string, wrapWidth: number): boolean {
  const length = line.trim().length;
  if (!Number.isFinite(wrapWidth)) return length < 56;
  return length <= wrapWidth - 12;
}

function shouldMergeParagraphFragments(prev: string, next: string): boolean {
  const a = prev.trim();
  const b = next.trim();
  if (!a || !b) return false;
  if (a.includes("\n") || b.includes("\n")) return false;
  if (isStructuralMarkdownLine(a) || isStructuralMarkdownLine(b)) return false;
  if (isAllCapsHeader(a) || isAllCapsHeader(b) || isMostlyAllCaps(a) || isMostlyAllCaps(b)) return false;
  if (looksLikeStandaloneHeading(a, b) || (looksLikeStandaloneHeading(b) && !followingContinuesSentence(b))) return false;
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
