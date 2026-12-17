/** How many words of a post body to show before the inline “more” control. */
export const POST_BODY_PREVIEW_WORDS = 100;

/**
 * First `limit` words of `body`, cut on a word boundary.
 * Whitespace and line breaks between those words stay as written.
 * `truncated` is true only when the body has more than `limit` words.
 * Truncated Markdown is closed so the preview does not keep a half-open marker.
 */
export function postBodyWordPreview(
  body: string,
  limit = POST_BODY_PREVIEW_WORDS,
): { text: string; truncated: boolean } {
  const re = /\S+/g;
  let count = 0;
  let end = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    count += 1;
    if (count > limit) {
      return { text: repairTruncatedMarkdown(body.slice(0, end)), truncated: true };
    }
    end = match.index + match[0].length;
  }
  return { text: body, truncated: false };
}

type Marker = { marker: string; index: number };

/** Close or drop Markdown left unfinished when a preview is cut on a word boundary. */
export function repairTruncatedMarkdown(input: string): string {
  let text = input;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = repairOnce(text);
    if (next === text) return text;
    text = next;
  }
  return text;
}

function repairOnce(input: string): string {
  const cut = findSafeCut(input);
  let text = input.slice(0, cut).replace(/[ \t]+$/g, "");
  if (unclosedFence(text)) text = `${text}\n\`\`\``;
  const open = openMarkers(text);
  for (let i = open.length - 1; i >= 0; i -= 1) {
    const after = text.slice(open[i].index + open[i].marker.length).trim();
    if (!after) return text.slice(0, open[i].index).replace(/[ \t]+$/g, "");
  }
  for (let i = open.length - 1; i >= 0; i -= 1) text += open[i].marker;
  return text;
}

function findSafeCut(text: string): number {
  let i = 0;
  let fence = false;
  while (i < text.length) {
    if (!fence && text.startsWith("```", i) && (i === 0 || text[i - 1] === "\n")) {
      fence = true;
      i += 3;
      continue;
    }
    if (fence) {
      if (text.startsWith("```", i) && text[i - 1] === "\n") {
        fence = false;
        i += 3;
        continue;
      }
      i += 1;
      continue;
    }
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end === -1) return i;
      i = end + 1;
      continue;
    }
    if (text[i] === "[") {
      const link = linkExtent(text, i);
      if (link === "incomplete") return i;
      if (typeof link === "number") {
        i = link;
        continue;
      }
    }
    i += 1;
  }
  return text.length;
}

function linkExtent(text: string, start: number): number | "incomplete" | null {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === "]" || text[i] === "\n" || text[i] === "[") break;
    i += 1;
  }
  if (i >= text.length) return "incomplete";
  if (text[i] !== "]") return null;
  if (text[i + 1] !== "(") return null;
  const endParen = text.indexOf(")", i + 2);
  if (endParen === -1) return "incomplete";
  const href = text.slice(i + 2, endParen);
  if (/\s/.test(href)) return null;
  return endParen + 1;
}

function unclosedFence(text: string): boolean {
  let open = false;
  const lines = text.split("\n");
  for (const line of lines) {
    if (line.startsWith("```")) open = !open;
  }
  return open;
}

function openMarkers(text: string): Marker[] {
  const stack: Marker[] = [];
  let i = 0;
  let fence = false;
  while (i < text.length) {
    if (!fence && text.startsWith("```", i) && (i === 0 || text[i - 1] === "\n")) {
      fence = true;
      i += 3;
      continue;
    }
    if (fence) {
      if (text.startsWith("```", i) && text[i - 1] === "\n") fence = false;
      i += fence ? 1 : 3;
      continue;
    }
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (text[i] === "[") {
      const link = linkExtent(text, i);
      if (typeof link === "number") {
        i = link;
        continue;
      }
    }
    if (text.startsWith("**", i) || text.startsWith("__", i)) {
      toggle(stack, text.slice(i, i + 2), i);
      i += 2;
      continue;
    }
    const star = starRole(text, i);
    if (star === "open") stack.push({ marker: "*", index: i });
    else if (star === "close") {
      const top = stack[stack.length - 1];
      if (top?.marker === "*") stack.pop();
    }
    if (star) {
      i += 1;
      continue;
    }
    i += 1;
  }
  return stack;
}

function toggle(stack: Marker[], marker: string, index: number) {
  const top = stack[stack.length - 1];
  if (top?.marker === marker) stack.pop();
  else stack.push({ marker, index });
}

function starRole(text: string, index: number): "open" | "close" | null {
  if (text[index] !== "*") return null;
  if (text[index + 1] === "*" || (index > 0 && text[index - 1] === "*")) return null;
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  if (/^\s*$/.test(text.slice(lineStart, index)) && text[index + 1] === " ") return null;
  const prev = index > 0 ? text[index - 1] : "";
  const next = text[index + 1] ?? "";
  const prevBoundary = prev === "" || /[\s(\[{"“]/.test(prev);
  const nextBoundary = next === "" || /[\s)\]}"”.,;:!?]/.test(next);
  if (prevBoundary && next !== "" && !/\s/.test(next)) return "open";
  if (!prevBoundary && prev !== "" && !/\s/.test(prev) && nextBoundary) return "close";
  return null;
}
