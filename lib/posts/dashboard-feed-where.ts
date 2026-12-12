import type { Prisma } from "@prisma/client";

export type DashboardFeedPostShape = {
  authorId: string;
  scope: string;
  /** User ids on PostVisibility. Empty + FAMILY means Everyone. */
  visibilityUserIds: string[];
  /** Members of the post's space, when scope is a space. */
  spaceMemberIds?: string[];
};

/**
 * Same rules as `dashboardFeedWhere`, for tests and client checks.
 * A FAMILY post with no visibility rows is visible to every verified member.
 */
export function isVisibleOnDashboardFeed(
  post: DashboardFeedPostShape,
  viewerId: string,
): boolean {
  if (post.authorId === viewerId) return true;
  if (post.scope === "FAMILY") {
    return post.visibilityUserIds.length === 0 || post.visibilityUserIds.includes(viewerId);
  }
  if (post.scope === "PRIVATE") {
    return post.visibilityUserIds.includes(viewerId);
  }
  if (post.scope === "BUSINESS" || post.scope === "CLUB" || post.scope === "CHURCH") {
    return (post.spaceMemberIds ?? []).includes(viewerId);
  }
  return false;
}

/**
 * Posts the viewer is allowed to see on the dashboard / open family feed.
 * Server-side only — never infer visibility from the client list alone.
 */
export function dashboardFeedWhere(viewerId: string): Prisma.PostWhereInput {
  return {
    OR: [
      { profile: { userId: viewerId } },
      // Family-wide: explicit scope, no per-recipient rows.
      { scope: "FAMILY", visibility: { none: {} } },
      // Legacy rows before scope migration: FAMILY default + visibility meant “sub-thread”.
      {
        AND: [
          { scope: "FAMILY" },
          { visibility: { some: {} } },
          {
            OR: [
              { profile: { userId: viewerId } },
              { visibility: { some: { userId: viewerId } } },
            ],
          },
        ],
      },
      {
        scope: "PRIVATE",
        OR: [
          { visibility: { some: { userId: viewerId } } },
          { profile: { userId: viewerId } },
        ],
      },
      {
        scope: { in: ["BUSINESS", "CLUB", "CHURCH"] },
        spaceId: { not: null },
        space: {
          members: { some: { userId: viewerId } },
        },
      },
    ],
  };
}
