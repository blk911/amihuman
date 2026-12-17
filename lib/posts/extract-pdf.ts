import { getDocumentProxy } from "unpdf";
import { isAllCapsHeader, looksLikeStandaloneHeading } from "@/lib/posts/text-lines";
import { joinWrappedLines } from "@/lib/posts/unwrap-hard-wraps";

type PdfFontInfo = {
  name?: string;
  bold?: boolean;
  italic?: boolean;
  black?: boolean;
};

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
};

type PdfPageLike = {
  getTextContent: () => Promise<{ items: unknown[]; styles?: Record<string, { fontFamily?: string }> }>;
  commonObjs: {
    get: (id: string, callback: (data: PdfFontInfo) => void, errorCallback?: (error: unknown) => void) => void;
  };
};

type Glyph = {
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
};

type Run = { text: string; bold: boolean; italic: boolean };

type Line = {
  y: number;
  x: number;
  width: number;
  fontSize: number;
  text: string;
  runs: Run[];
  allBold: boolean;
};

type Block =
  | { type: "h"; level: 1 | 2 | 3; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

/**
 * Rebuild a document from PDF text positions: font size, bold/italic font style,
 * vertical gaps, and line width. Mid-sentence wraps rejoin. Paragraphs and
 * headings stay separate. The result is portable Markdown.
 */
export async function extractPdfMarkdown(data: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(data, {
    fontExtraProperties: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  try {
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = (await pdf.getPage(number)) as PdfPageLike;
      const markdown = await pageToMarkdown(page);
      if (markdown) pages.push(markdown);
    }
    return pages.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
  } finally {
    const closable = pdf as { destroy?: () => Promise<void> | void };
    await closable.destroy?.();
  }
}

async function pageToMarkdown(page: PdfPageLike): Promise<string> {
  const content = await page.getTextContent();
  const fonts = await loadFonts(page, content.items);
  const glyphs = itemsToGlyphs(content.items, content.styles ?? {}, fonts);
  const lines = clusterLines(glyphs);
  if (!lines.length) return "";
  return blocksToMarkdown(linesToBlocks(lines));
}

async function loadFonts(page: PdfPageLike, items: unknown[]): Promise<Map<string, PdfFontInfo>> {
  const names = new Set<string>();
  for (const item of items) {
    const fontName = (item as PdfTextItem).fontName;
    if (fontName) names.add(fontName);
  }
  const fonts = new Map<string, PdfFontInfo>();
  await Promise.all(
    Array.from(names).map(async (name) => {
      const info = await new Promise<PdfFontInfo>((resolve) => {
        try {
          page.commonObjs.get(name, (data) => resolve(data ?? {}), () => resolve({}));
        } catch {
          resolve({});
        }
      });
      fonts.set(name, info);
    }),
  );
  return fonts;
}

function itemsToGlyphs(
  items: unknown[],
  styles: Record<string, { fontFamily?: string }>,
  fonts: Map<string, PdfFontInfo>,
): Glyph[] {
  const glyphs: Glyph[] = [];
  for (const raw of items) {
    const item = raw as PdfTextItem;
    if (!item || typeof item.str !== "string" || !item.str) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [];
    const x = numberOr(transform[4], 0);
    const y = numberOr(transform[5], 0);
    const fontSize = Math.hypot(numberOr(transform[2], 0), numberOr(transform[3], 0)) || numberOr(item.height, 12) || 12;
    const fontName = item.fontName ?? "";
    const style = fontStyle(fonts.get(fontName), styles[fontName]?.fontFamily);
    glyphs.push({
      text: item.str,
      x,
      y,
      width: numberOr(item.width, 0),
      fontSize,
      bold: style.bold,
      italic: style.italic,
    });
  }
  return glyphs;
}

function fontStyle(font: PdfFontInfo | undefined, family: string | undefined): { bold: boolean; italic: boolean } {
  const name = `${font?.name ?? ""} ${family ?? ""}`;
  const bold = font?.bold === true || font?.black === true || /bold|black|heavy|semibold|demi/i.test(name);
  const italic = font?.italic === true || /italic|oblique/i.test(name);
  return { bold, italic };
}

function clusterLines(glyphs: Glyph[]): Line[] {
  const sorted = [...glyphs].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: Glyph[][] = [];
  for (const glyph of sorted) {
    const group = groups[groups.length - 1];
    const anchor = group?.[0];
    const tolerance = Math.max(2, (anchor?.fontSize ?? glyph.fontSize) * 0.35);
    if (!group || !anchor || Math.abs(anchor.y - glyph.y) > tolerance) groups.push([glyph]);
    else group.push(glyph);
  }
  return groups.map(lineFromGlyphs).filter((line): line is Line => line !== null);
}

function lineFromGlyphs(glyphs: Glyph[]): Line | null {
  const ordered = [...glyphs].sort((a, b) => a.x - b.x);
  const runs: Run[] = [];
  let cursor = 0;
  let started = false;
  for (const glyph of ordered) {
    const gap = started ? glyph.x - cursor : 0;
    const needsSpace =
      started &&
      gap > Math.max(1.15, glyph.fontSize * 0.17) &&
      !glyph.text.startsWith(" ") &&
      !runs[runs.length - 1]?.text.endsWith(" ");
    const text = `${needsSpace ? " " : ""}${glyph.text}`;
    const last = runs[runs.length - 1];
    if (last && last.bold === glyph.bold && last.italic === glyph.italic) last.text += text;
    else runs.push({ text, bold: glyph.bold, italic: glyph.italic });
    cursor = Math.max(cursor, glyph.x + Math.max(glyph.width, 0));
    started = true;
  }
  const text = runs
    .map((run) => run.text)
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  if (!text) return null;
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const fontSize = dominantFontSize(ordered);
  const letters = text.replace(/\s/g, "").length;
  const boldLetters = runs
    .filter((run) => run.bold)
    .reduce((sum, run) => sum + run.text.replace(/\s/g, "").length, 0);
  return {
    y: first.y,
    x: first.x,
    width: Math.max(0, last.x + Math.max(last.width, 0) - first.x),
    fontSize,
    text,
    runs: runs.map((run) => ({ ...run, text: run.text.replace(/\s+/g, " ") })).filter((run) => run.text.trim() || run.text.includes(" ")),
    allBold: letters > 0 && boldLetters / letters >= 0.85,
  };
}

function dominantFontSize(glyphs: Glyph[]): number {
  const buckets = new Map<number, number>();
  for (const glyph of glyphs) {
    const size = Math.round(glyph.fontSize * 2) / 2;
    const weight = glyph.text.trim().length;
    if (!weight) continue;
    buckets.set(size, (buckets.get(size) ?? 0) + weight);
  }
  let best = glyphs[0]?.fontSize ?? 12;
  let bestWeight = -1;
  for (const [size, weight] of Array.from(buckets)) {
    if (weight > bestWeight) {
      best = size;
      bestWeight = weight;
    }
  }
  return best;
}

function linesToBlocks(lines: Line[]): Block[] {
  const bodySize = bodyFontSize(lines);
  const contentWidth = columnWidth(lines, bodySize);
  const leading = normalLeading(lines, bodySize);
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const level = headingLevel(line, bodySize, contentWidth);
    if (level) {
      blocks.push({ type: "h", level, text: headingText(line) });
      index += 1;
      continue;
    }
    const kind = listKind(line.text);
    if (kind) {
      const items: string[] = [];
      while (index < lines.length && listKind(lines[index].text) === kind && headingLevel(lines[index], bodySize, contentWidth) === 0) {
        const first = stripListMarker(lineMarkdown(lines[index]));
        const parts = [first];
        const itemLine = lines[index];
        index += 1;
        while (
          index < lines.length &&
          !listKind(lines[index].text) &&
          headingLevel(lines[index], bodySize, contentWidth) === 0 &&
          continuesListItem(itemLine, lines[index], contentWidth, leading)
        ) {
          parts.push(lineMarkdown(lines[index]));
          index += 1;
        }
        items.push(joinMarkdown(parts));
      }
      blocks.push({ type: kind, items });
      continue;
    }
    const parts = [lineMarkdown(line)];
    let previous = line;
    index += 1;
    while (index < lines.length && sameParagraph(previous, lines[index], contentWidth, leading)) {
      if (headingLevel(lines[index], bodySize, contentWidth) || listKind(lines[index].text)) break;
      parts.push(lineMarkdown(lines[index]));
      previous = lines[index];
      index += 1;
    }
    const text = joinMarkdown(parts);
    if (text) blocks.push({ type: "p", text });
  }
  return blocks;
}

function bodyFontSize(lines: Line[]): number {
  const counts = new Map<number, number>();
  for (const line of lines) {
    const size = Math.round(line.fontSize);
    const weight = Math.max(1, line.text.replace(/\s/g, "").length);
    counts.set(size, (counts.get(size) ?? 0) + weight);
  }
  let best = 12;
  let bestWeight = -1;
  for (const [size, weight] of Array.from(counts)) {
    if (weight > bestWeight) {
      best = size;
      bestWeight = weight;
    }
  }
  return best || 12;
}

function columnWidth(lines: Line[], bodySize: number): number {
  const widths = lines.filter((line) => Math.abs(line.fontSize - bodySize) <= 1.25).map((line) => line.width);
  const pool = widths.length ? widths : lines.map((line) => line.width);
  return pool.reduce((best, width) => Math.max(best, width), 1);
}

function normalLeading(lines: Line[], bodySize: number): number {
  const gaps: number[] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const gap = lines[index - 1].y - lines[index].y;
    if (gap >= bodySize * 0.85 && gap <= bodySize * 1.6) gaps.push(gap);
  }
  if (!gaps.length) return bodySize * 1.2;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

function headingLevel(line: Line, bodySize: number, contentWidth: number): 0 | 1 | 2 | 3 {
  const text = line.text.trim();
  if (!text || listKind(text)) return 0;
  const ratio = line.fontSize / Math.max(bodySize, 1);
  const short = line.width < contentWidth * 0.92 && text.length <= 100;
  if (!short) return 0;
  if (ratio >= 1.45) return 1;
  if (ratio >= 1.15) return 2;
  if (
    ratio >= 1.08 &&
    line.width < contentWidth * 0.82 &&
    text.length <= 80 &&
    (line.allBold || isAllCapsHeader(text) || looksLikeStandaloneHeading(text))
  ) {
    return 3;
  }
  return 0;
}

function sameParagraph(previous: Line, next: Line, contentWidth: number, leading: number): boolean {
  if (listKind(next.text)) return false;
  if (Math.abs(previous.fontSize - next.fontSize) > 1.25) return false;
  const gap = previous.y - next.y;
  if (gap > leading * 1.35) return false;
  if (isShortLine(previous, contentWidth) && (endsSentence(previous.text) || previous.text.trim().length < 48)) return false;
  return true;
}

function continuesListItem(previous: Line, next: Line, contentWidth: number, leading: number): boolean {
  if (listKind(next.text)) return false;
  const gap = previous.y - next.y;
  if (gap > leading * 1.35) return false;
  return next.x > previous.x + 6 || !isShortLine(previous, contentWidth);
}

function isShortLine(line: Line, contentWidth: number): boolean {
  if (contentWidth < 80) return false;
  return line.width < contentWidth * 0.86;
}

function listKind(text: string): "ul" | "ol" | null {
  const trimmed = text.trim();
  if (/^(?:[-*+•·●▪◦])\s+\S/.test(trimmed)) return "ul";
  if (/^\d{1,3}[.)]\s+\S/.test(trimmed)) return "ol";
  return null;
}

function stripListMarker(text: string): string {
  return text.replace(/^(?:[-*+•·●▪◦]|\d{1,3}[.)])\s+/, "").trim();
}

function headingText(line: Line): string {
  if (line.allBold) return escapeMarkdown(line.text).replace(/\s+/g, " ").trim();
  return lineMarkdown(line);
}

function lineMarkdown(line: Line): string {
  return runsToMarkdown(line.runs).replace(/\s+/g, " ").trim();
}

function runsToMarkdown(runs: Run[]): string {
  return runs
    .map((run) => wrapRun(escapeMarkdown(run.text), run.bold, run.italic))
    .join("")
    .replace(/[ \t]{2,}/g, " ");
}

function wrapRun(text: string, bold: boolean, italic: boolean): string {
  if (!text.trim() || (!bold && !italic)) return text;
  const lead = /^\s*/.exec(text)?.[0] ?? "";
  const trail = /\s*$/.exec(text)?.[0] ?? "";
  const core = text.trim();
  if (!core) return text;
  if (bold && italic) return `${lead}***${core}***${trail}`;
  if (bold) return `${lead}**${core}**${trail}`;
  return `${lead}*${core}*${trail}`;
}

function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_{}\[\]|]/g, (ch) => `\\${ch}`);
}

function joinMarkdown(parts: string[]): string {
  return parts.reduce((joined, part) => (joined ? joinWrappedLines(joined, part) : part), "").trim();
}

function endsSentence(text: string): boolean {
  return /[.!?]["')”’\]]*$/.test(text.trim());
}

function blocksToMarkdown(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.type === "h") return `${"#".repeat(block.level)} ${block.text}`.trim();
      if (block.type === "ul") return block.items.map((item) => `- ${item}`).join("\n");
      if (block.type === "ol") return block.items.map((item, index) => `${index + 1}. ${item}`).join("\n");
      return block.text;
    })
    .filter((block) => block.trim())
    .join("\n\n")
    .trim();
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
