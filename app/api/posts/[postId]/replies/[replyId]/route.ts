// PATCH/DELETE — reply author edits or deletes; the post author can delete

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { viewerCanAccessPost } from "@/lib/posts/post-scope-access";

type Context = { params: { postId: string; replyId: string } };

const editSchema = z.object({
  body: z.string().trim().min(1),
});

export async function PATCH(req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const ok = await viewerCanAccessPost(user.id, params.postId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const parsed = editSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Reply must include some text." }, { status: 400 });
    }

    const reply = await prisma.postReply.findFirst({
      where: { id: params.replyId, postId: params.postId },
      select: { id: true, userId: true },
    });
    if (!reply) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (reply.userId !== user.id) {
      return NextResponse.json({ error: "Only the author can edit this reply." }, { status: 403 });
    }

    const updated = await prisma.postReply.update({
      where: { id: reply.id },
      data: { body: parsed.data.body },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, photoUrl: true } },
      },
    });
    return NextResponse.json({ reply: updated });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const ok = await viewerCanAccessPost(user.id, params.postId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const reply = await prisma.postReply.findFirst({
      where: { id: params.replyId, postId: params.postId },
      select: {
        id: true,
        userId: true,
        post: { select: { profile: { select: { userId: true } } } },
      },
    });
    if (!reply) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const postAuthor = reply.post.profile.userId === user.id;
    if (reply.userId !== user.id && !postAuthor) {
      return NextResponse.json({ error: "Not allowed to delete this reply." }, { status: 403 });
    }

    await prisma.postReply.delete({ where: { id: reply.id } });
    const count = await prisma.postReply.count({ where: { postId: params.postId } });
    return NextResponse.json({ success: true, count });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
