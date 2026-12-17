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
 * A short label that should stay on its own line (a title), not a wrapped sentence fragment.
 * A following line that continues in lowercase means this is not a title.
 */
export function looksLikeShortTitle(line: string, following?: string): boolean {
  const t = line.trim();
  if (isAllCapsHeader(t)) return true;
  if (following && /^[a-z(“"']/.test(following.trim())) return false;
  if (t.length < 2 || t.length > 42) return false;
  if (/^[a-z0-9(“"']/.test(t)) return false;
  if (/[,:;–—-]$/.test(t)) return false;
  if (/[.!?]$/.test(t)) return false;
  if (isListItemLine(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 6) return false;
  return /^[A-Z0-9]/.test(t);
}

export function isStructuralMarkdownLine(line: string): boolean {
  const first = line.trim().split("\n")[0] ?? "";
  return /^(?:#{1,6}\s|>\s?|```|\s*[-*+]\s+|\s*\d{1,3}[.)]\s+)/.test(first);
}
