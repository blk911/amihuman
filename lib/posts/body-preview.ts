/** How many words of a post body to show before the inline “more” control. */
export const POST_BODY_PREVIEW_WORDS = 100;

/**
 * First `limit` words of `body`, cut on a word boundary.
 * Whitespace and line breaks between those words stay as written.
 * `truncated` is true only when the body has more than `limit` words.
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
      return { text: body.slice(0, end), truncated: true };
    }
    end = match.index + match[0].length;
  }
  return { text: body, truncated: false };
}
