// PATCH  /api/posts/[postId] — author edits title/body
// DELETE /api/posts/[postId] — remove post (owner or founder/admin)

import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

const updatePostSchema = z.object({
  body: z.string().trim(),
  title: z.string().nullable().optional(),
});

type RouteCtx = { params: Promise<{ postId: string }> };

export async function PATCH(req: NextRequest, routeCtx: RouteCtx) {
  try {
    const user = await requireAuth();
    const { postId } = await routeCtx.params;

    if (!postId?.trim()) {
      return NextResponse.json({ error: "postId required" }, { status: 400 });
    }

    const parsed = updatePostSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid post." }, { status: 400 });
    }

    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: { profile: { select: { userId: true } } },
    });

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    if (post.profile.userId !== user.id) {
      return NextResponse.json({ error: "Only the author can edit this post." }, { status: 403 });
    }

    if (!parsed.data.body && !post.imageUrl) {
      return NextResponse.json({ error: "Post must include some text." }, { status: 400 });
    }

    const title =
      parsed.data.title == null
        ? parsed.data.title
        : parsed.data.title.trim() || null;

    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        body: parsed.data.body,
        ...(title !== undefined ? { title } : {}),
      },
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/family-vault/posts");
    revalidatePath("/profile");

    return NextResponse.json({
      success: true,
      post: {
        id: updated.id,
        title: updated.title,
        body: updated.body,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, routeCtx: RouteCtx) {
  try {
    const user = await requireAuth();
    const { postId } = await routeCtx.params;

    if (!postId?.trim()) {
      return NextResponse.json({ error: "postId required" }, { status: 400 });
    }

    const post = await prisma.post.findUnique({
      where:   { id: postId },
      include: { profile: { select: { userId: true } } },
    });

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const isOwner = post.profile.userId === user.id;
    const isAdmin = user.role === "founder" || user.role === "admin";

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Not allowed to delete this post" }, { status: 403 });
    }

    await prisma.post.delete({ where: { id: postId } });

    revalidatePath("/dashboard");
    revalidatePath("/family-vault/posts");

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
