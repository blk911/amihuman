/** Shared line classifiers for paste cleanup and post rendering. */

export function isListItemLine(line: string): boolean {
  return /^\s*(?:[-*+•·●▪◦]|\d{1,3}[.)])\s+\S/.test(line);
}

export function isAllCapsHeader(line: string): boolean {
  const t = line.trim();
  if (t.length < 2 || t.length > 80) return false;
  if (/[,:;]$/.test(t)) return false;
  const words = t.split(/\s+/);
  if (/[.!?]$/.test(t) && words.length > 6) return false;
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length < 2) return false;
  return letters === letters.toUpperCase();
}

/**
 * The next line continues the same sentence (lowercase, or a quote that opens in lowercase).
 * A capital letter after a quotation mark is a new sentence, not a wrap.
 */
export function followingContinuesSentence(following?: string): boolean {
  if (!following) return false;
  const next = following.trim();
  return /^[a-z(]/.test(next) || /^[“"'][a-z(]/.test(next);
}

/**
 * A short label that should stay on its own line (a title), not a wrapped sentence fragment.
 * A following line that continues in lowercase means this is not a title.
 */
export function looksLikeShortTitle(line: string, following?: string): boolean {
  const t = line.trim();
  if (isAllCapsHeader(t)) return true;
  if (followingContinuesSentence(following)) return false;
  if (t.length < 2 || t.length > 42) return false;
  if (/^[a-z0-9(“"']/.test(t)) return false;
  if (/[,:;–—-]$/.test(t)) return false;
  if (/[.!?]$/.test(t)) return false;
  if (isListItemLine(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 6) return false;
  return /^[A-Z0-9]/.test(t);
}

/**
 * A title-case label that stands alone, including short headings that end with a period
 * ("Nothing Leaps. It Spreads."). A real sentence with lowercase words is not a heading.
 */
export function looksLikeStandaloneHeading(line: string, following?: string): boolean {
  if (looksLikeShortTitle(line, following)) return true;
  const t = line.trim();
  if (followingContinuesSentence(following)) return false;
  if (t.length < 2 || t.length > 52) return false;
  if (/^[a-z0-9(“"']/.test(t)) return false;
  if (isListItemLine(t)) return false;
  if (!/[.!?]$/.test(t)) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 8) return false;
  const cores = words.map((word) => word.replace(/^["'“”‘’]+|["'“”‘’.,!?;:]+$/g, ""));
  if (cores.some((word) => !word || /^[a-z]/.test(word))) return false;
  return cores.every((word) => /^[A-Z0-9]/.test(word));
}

/** A subtitle set in capitals, even when it is too long for the short-header check. */
export function isMostlyAllCaps(line: string): boolean {
  const letters = line.replace(/[^A-Za-z]/g, "");
  if (letters.length < 8) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length > 0.85;
}

export function isStructuralMarkdownLine(line: string): boolean {
  const first = line.trim().split("\n")[0] ?? "";
  return /^(?:#{1,6}\s|>\s?|```|\s*[-*+]\s+|\s*\d{1,3}[.)]\s+)/.test(first);
}
