// GET/POST — the viewer's up/down vote and the post's net score

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { viewerCanAccessPost } from "@/lib/posts/post-scope-access";

type Context = { params: { postId: string } };

const voteSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

async function voteState(postId: string, userId: string) {
  const [mine, totals] = await Promise.all([
    prisma.postVote.findUnique({
      where: { postId_userId: { postId, userId } },
      select: { value: true },
    }),
    prisma.postVote.aggregate({
      where: { postId },
      _sum: { value: true },
    }),
  ]);
  const vote = mine?.value === 1 || mine?.value === -1 ? mine.value : 0;
  return { vote, score: totals._sum.value ?? 0 };
}

export async function GET(_req: NextRequest, { params }: Context) {
  try {
    const user = await requireAuth();
    const ok = await viewerCanAccessPost(user.id, params.postId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(await voteState(params.postId, user.id));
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

    const parsed = voteSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Vote must be 1, -1, or 0." }, { status: 400 });
    }

    if (parsed.data.value === 0) {
      await prisma.postVote.deleteMany({
        where: { postId: params.postId, userId: user.id },
      });
    } else {
      await prisma.postVote.upsert({
        where: { postId_userId: { postId: params.postId, userId: user.id } },
        create: { postId: params.postId, userId: user.id, value: parsed.data.value },
        update: { value: parsed.data.value },
      });
    }

    return NextResponse.json(await voteState(params.postId, user.id));
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
