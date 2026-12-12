/** Client helper — author edits a dashboard / open-feed post. */

export type UpdatedPost = {
  id: string;
  title: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type UpdatePostResult =
  | { ok: true; post: UpdatedPost }
  | { ok: false; error: string; status: number };

export async function updatePostClient(
  postId: string,
  input: { body: string; title?: string | null },
): Promise<UpdatePostResult> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  let body: { error?: string; post?: UpdatedPost } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }

  if (!res.ok || !body.post) {
    return {
      ok: false,
      error: body.error ?? "Could not save this post.",
      status: res.status,
    };
  }

  return { ok: true, post: body.post };
}
