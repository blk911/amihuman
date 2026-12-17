export type PostFormatAction = "bold" | "italic" | "heading" | "quote" | "list";

export type FormatEdit = {
  replaceStart: number;
  replaceEnd: number;
  insert: string;
  selectionStart: number;
  selectionEnd: number;
};

export function applyPostFormat(value: string, selectionStart: number, selectionEnd: number, action: PostFormatAction): FormatEdit {
  const start = Math.min(selectionStart, selectionEnd);
  const end = Math.max(selectionStart, selectionEnd);
  if (action === "bold") return wrapSelection(value, start, end, "**");
  if (action === "italic") return wrapSelection(value, start, end, "*");
  if (action === "heading") return toggleLinePrefix(value, start, end, "## ", { replace: /^#{1,3}\s+/ });
  if (action === "quote") return toggleLinePrefix(value, start, end, "> ");
  return toggleLinePrefix(value, start, end, "- ", { replace: /^(?:[-*+]|\d{1,3}\.)\s+/ });
}

function wrapSelection(value: string, start: number, end: number, marker: string): FormatEdit {
  const selected = value.slice(start, end);
  const before = value.slice(Math.max(0, start - marker.length), start);
  const after = value.slice(end, end + marker.length);
  const beforeIsLongerMarker =
    marker.length === 1 && value.slice(Math.max(0, start - 2), start) === marker + marker;
  const afterIsLongerMarker = marker.length === 1 && value.slice(end, end + 2) === marker + marker;
  if (before === marker && after === marker && !beforeIsLongerMarker && !afterIsLongerMarker) {
    return {
      replaceStart: start - marker.length,
      replaceEnd: end + marker.length,
      insert: selected,
      selectionStart: start - marker.length,
      selectionEnd: end - marker.length,
    };
  }
  const selectedIsLongerMarker =
    marker.length === 1 && selected.startsWith(marker + marker) && selected.endsWith(marker + marker);
  if (
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    selected.length >= marker.length * 2 + 1 &&
    !selectedIsLongerMarker
  ) {
    const inner = selected.slice(marker.length, -marker.length);
    return {
      replaceStart: start,
      replaceEnd: end,
      insert: inner,
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }
  const insert = `${marker}${selected}${marker}`;
  const cursor = start + marker.length;
  return {
    replaceStart: start,
    replaceEnd: end,
    insert,
    selectionStart: selected ? cursor : cursor,
    selectionEnd: selected ? cursor + selected.length : cursor,
  };
}

function toggleLinePrefix(
  value: string,
  start: number,
  end: number,
  prefix: string,
  options?: { replace?: RegExp },
): FormatEdit {
  const bounds = lineBounds(value, start, end);
  const block = value.slice(bounds.start, bounds.end);
  const lines = block.split("\n");
  const contentLines = lines.filter((line) => line.trim().length > 0);
  const allPrefixed = contentLines.length > 0 && contentLines.every((line) => line.startsWith(prefix));
  const nextLines = lines.map((line) => {
    if (!line.trim()) return line;
    if (allPrefixed) return line.startsWith(prefix) ? line.slice(prefix.length) : line;
    const stripped = options?.replace ? line.replace(options.replace, "") : line;
    if (stripped.startsWith(prefix)) return stripped;
    return `${prefix}${stripped}`;
  });
  const insert = nextLines.join("\n");
  const delta = insert.length - block.length;
  const anchor = Math.max(bounds.start, start);
  const selectionStart = Math.min(bounds.start + insert.length, Math.max(bounds.start, anchor + (allPrefixed ? -prefix.length : prefix.length)));
  const selectionEnd = start === end ? selectionStart : Math.min(bounds.start + insert.length, end + delta);
  return {
    replaceStart: bounds.start,
    replaceEnd: bounds.end,
    insert,
    selectionStart,
    selectionEnd: Math.max(selectionStart, selectionEnd),
  };
}

function lineBounds(value: string, start: number, end: number): { start: number; end: number } {
  const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  let lineEnd = value.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = value.length;
  if (end > start && value[end - 1] === "\n") lineEnd = end - 1;
  return { start: lineStart, end: lineEnd };
}
