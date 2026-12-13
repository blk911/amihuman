// GET/POST — one-level replies on a post, oldest first

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { viewerCanAccessPost } from "@/lib/posts/post-scope-access";

type Context = { params: { postId: string } };

const replySchema = z.object({
  body: z.string().trim().min(1),
});

const replyUser = {
  user: {
    select: { id: true, firstName: true, lastName: true, photoUrl: true },
  },
} as const;

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const ok = await viewerCanAccessPost(user.id, params.postId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const summary = req.nextUrl.searchParams.get("summary") === "1";
    const count = await prisma.postReply.count({ where: { postId: params.postId } });
    if (summary) return NextResponse.json({ count });

    const replies = await prisma.postReply.findMany({
      where: { postId: params.postId },
      orderBy: { createdAt: "asc" },
      include: replyUser,
    });
    return NextResponse.json({ count, replies });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const ok = await viewerCanAccessPost(user.id, params.postId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const parsed = replySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Reply must include some text." }, { status: 400 });
    }

    const reply = await prisma.postReply.create({
      data: { postId: params.postId, userId: user.id, body: parsed.data.body },
      include: replyUser,
    });
    const count = await prisma.postReply.count({ where: { postId: params.postId } });
    return NextResponse.json({ reply, count });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
