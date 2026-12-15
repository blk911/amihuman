// GET — get a single authenticated member's public profile

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { PROFILE_SCALAR_SELECT } from "@/lib/profile/prisma-select";
import { getProfilePostsForViewer } from "@/lib/posts/queries";
import { profileAccess } from "@/lib/profile/connect";
import { verifiedIds } from "@/lib/universe/view";

type Context = { params: { userId: string } };

export async function GET(_req: NextRequest, routeCtx: Context) {
  return withApiTrace(_req, "/api/members/[userId]", async (_req: NextRequest, routeCtx) => {
const { params } = routeCtx;

  try {
    const viewer = await requireAuth();
    const [user, posts] = await Promise.all([
      prisma.user.findUnique({
        where: { id: params.userId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          photoUrl: true,
          role: true,
          createdAt: true,
          profile: {
            select: {
              ...PROFILE_SCALAR_SELECT,
              photos: { orderBy: { createdAt: "desc" } },
            },
          },
        },
      }),
      getProfilePostsForViewer(params.userId, viewer.id),
    ]);

    if (!user || !user.profile) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const access = await profileAccess(viewer.id, user.id);
    const verified = (await verifiedIds([user.id])).has(user.id);
    if (!access.full) {
      return NextResponse.json({
        access,
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          photoUrl: user.photoUrl,
          role: user.role,
          verified,
          createdAt: user.createdAt,
          profile: { id: user.profile.id, coverUrl: user.profile.coverUrl, photos: [], posts: [] },
        },
      });
    }

    return NextResponse.json({
      access,
      user: { ...user, verified, profile: { ...user.profile, posts } },
    });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  }, routeCtx);
}
