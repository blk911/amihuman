/** Allow only http(s) and mailto links in post bodies. Everything else is plain text. */
export function safePostHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const href = raw.trim().replace(/[\u0000-\u001F\u007F]+/g, "");
  if (!href || /[\s<>]/.test(href)) return null;
  const lower = href.toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) {
    try {
      const url = new URL(href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      return href;
    } catch {
      return null;
    }
  }
  if (lower.startsWith("mailto:")) {
    if (/%0a|%0d/i.test(href)) return null;
    const address = href.slice("mailto:".length);
    if (!address || address.startsWith("?")) return null;
    return href;
  }
  return null;
}

export function postLinkProps(href: string): { href: string; target: "_blank"; rel: "noopener noreferrer" } | null {
  const safe = safePostHref(href);
  if (!safe) return null;
  return { href: safe, target: "_blank", rel: "noopener noreferrer" };
}
