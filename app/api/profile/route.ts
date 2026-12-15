// app/api/profile/route.ts
// GET /api/profile — current user's profile
// PATCH /api/profile — update current user's profile

import { withApiTrace } from "@/lib/trace";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { getProfilePostsForViewer } from "@/lib/posts/queries";
import { PROFILE_PAGE_SELECT, PROFILE_SCALAR_SELECT } from "@/lib/profile/prisma-select";
import { getProfilePhoneSafe } from "@/lib/profile/phone";
import { z } from "zod";

export async function GET(req: NextRequest) {
  return withApiTrace(req, "/api/profile", async (req: NextRequest) => {

  try {
    const user = await requireAuth();

    const [profile, posts, phone] = await Promise.all([
      prisma.profile.findUnique({
        where: { userId: user.id },
        select: PROFILE_PAGE_SELECT,
      }),
      getProfilePostsForViewer(user.id, user.id),
      getProfilePhoneSafe(user.id),
    ]);

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    return NextResponse.json({
      profile: {
        ...profile,
        phone: phone ?? "",
        user: {
          ...profile.user,
          selfServiceIdentityChangesRemaining: user.selfServiceIdentityChangesRemaining,
        },
        posts,
      },
    });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  });
}

const updateSchema = z.object({
  bio:           z.string().max(500).optional(),
  familyRole:    z.string().optional(),
  location:      z.string().max(120).optional(),
  isPublicInTree: z.boolean().optional(),
  showDob:       z.boolean().optional(),
  idleTimeoutMinutes: z.union([z.literal(3), z.literal(5), z.literal(10)]).optional(),
  universeVisibility: z.enum(["network", "standard", "level_1_2"]).optional(),
});

export async function PATCH(req: NextRequest) {
  return withApiTrace(req, "/api/profile", async (req: NextRequest) => {

  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Please check your profile fields and try again" }, { status: 400 });
    }

    const { idleTimeoutMinutes, universeVisibility, ...profileFields } = parsed.data;

    const hasProfileUpdates = Object.keys(profileFields).length > 0;

    const profile = hasProfileUpdates
      ? await prisma.profile.update({
          where: { userId: user.id },
          data: profileFields,
          select: PROFILE_SCALAR_SELECT,
        })
      : await prisma.profile.findUniqueOrThrow({
          where: { userId: user.id },
          select: PROFILE_SCALAR_SELECT,
        });

    if (idleTimeoutMinutes !== undefined || universeVisibility !== undefined) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...(idleTimeoutMinutes !== undefined ? { idleTimeoutMinutes } : {}),
          ...(universeVisibility !== undefined ? { universeVisibility } : {}),
        },
      });
    }

    return NextResponse.json({ success: true, profile });
  } catch (err: any) {
    if (err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
  });
}
