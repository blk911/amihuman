/**
 * Human Ledger Queries
 * 
 * Database queries for the public Human Ledger.
 * All queries filter out private data and respect visibility settings.
 */

import { prisma } from "@/lib/db/prisma";
import { DOXED_THRESHOLD } from "@/lib/trust/config";
import type {
  LedgerProfile,
  LedgerMember,
  LedgerLineageNode,
  LedgerTrustUnit,
  LedgerInvitee,
  LedgerSearchResult,
  LedgerVisibility,
} from "./types";

/**
 * Check if a user is public in the ledger.
 * For now, we use isPublicInTree from their profile.
 * TODO: Add a dedicated ledger opt-in field if needed.
 */
function getVisibility(profile: { isPublicInTree: boolean } | null): LedgerVisibility {
  return profile?.isPublicInTree ? "public" : "anonymous";
}

/**
 * Get a member's trust unit count
 */
async function getTrustUnitCount(userId: string): Promise<number> {
  return prisma.trustUnitMember.count({
    where: {
      userId,
      trustUnit: { status: "ACTIVE" },
    },
  });
}

/**
 * Get total network size (active members)
 */
export async function getNetworkSize(): Promise<number> {
  return prisma.user.count({
    where: { status: "active" },
  });
}

/**
 * Find a user by their handle.
 * First tries the dedicated handle field, then falls back to firstName-lastName pattern.
 */
export async function findUserByHandle(handle: string) {
  const normalizedHandle = handle.toLowerCase().replace(/[^a-z0-9-]/g, "");
  
  // First, try to find by dedicated handle field (exact match, case-insensitive)
  const byHandle = await prisma.user.findFirst({
    where: {
      status: "active",
      handle: { equals: normalizedHandle, mode: "insensitive" },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      handle: true,
      photoUrl: true,
      createdAt: true,
      invitedById: true,
      isFounder: true,
      profile: { select: { isPublicInTree: true } },
    },
  });
  
  if (byHandle) return byHandle;
  
  // Fallback: try firstName-lastName pattern (for users without a custom handle)
  const users = await prisma.user.findMany({
    where: { status: "active" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      handle: true,
      photoUrl: true,
      createdAt: true,
      invitedById: true,
      isFounder: true,
      profile: { select: { isPublicInTree: true } },
    },
  });

  return users.find((u) => {
    const nameHandle = `${u.firstName}-${u.lastName}`.toLowerCase().replace(/[^a-z0-9-]/g, "");
    return nameHandle === normalizedHandle;
  });
}

/**
 * Generate a handle from a user's name (fallback when no custom handle is set)
 */
export function generateHandleFromName(firstName: string, lastName: string): string {
  return `${firstName}-${lastName}`.toLowerCase().replace(/[^a-z0-9-]/g, "");
}

/**
 * Get the handle to display for a user.
 * Uses custom handle if set, otherwise generates from name.
 */
export function getDisplayHandle(user: { handle?: string | null; firstName: string; lastName: string }): string {
  if (user.handle && user.handle.trim()) {
    return user.handle.toLowerCase();
  }
  return generateHandleFromName(user.firstName, user.lastName);
}

/**
 * Get invite lineage (chain of inviters going up to root)
 */
type InviterInfo = {
  invitedById: string | null;
  invitedBy: {
    id: string;
    firstName: string;
    lastName: string;
    handle: string | null;
    photoUrl: string | null;
    isFounder: boolean;
    profile: { isPublicInTree: boolean } | null;
  } | null;
} | null;

async function getLineage(userId: string, maxDepth = 20): Promise<LedgerLineageNode[]> {
  const lineage: LedgerLineageNode[] = [];
  let currentUserId: string | null = userId;
  let depth = 0;

  while (currentUserId && depth < maxDepth) {
    const userWithInviter: InviterInfo = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: {
        invitedById: true,
        invitedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            handle: true,
            photoUrl: true,
            isFounder: true,
            profile: { select: { isPublicInTree: true } },
          },
        },
      },
    });

    if (!userWithInviter?.invitedBy) break;

    const inviter = userWithInviter.invitedBy;
    const visibility = getVisibility(inviter.profile);
    const trustUnitCount = await getTrustUnitCount(inviter.id);

    depth++;
    lineage.push({
      handle: visibility === "public" ? getDisplayHandle(inviter) : null,
      displayName: visibility === "public" ? `${inviter.firstName} ${inviter.lastName}` : null,
      photoUrl: visibility === "public" ? inviter.photoUrl : null,
      visibility,
      isDoxed: trustUnitCount >= DOXED_THRESHOLD,
      depth,
      isFounder: inviter.isFounder,
    });

    currentUserId = userWithInviter.invitedById;
  }

  return lineage;
}

/**
 * Get trust units for a user
 */
async function getUserTrustUnits(userId: string): Promise<LedgerTrustUnit[]> {
  const memberships = await prisma.trustUnitMember.findMany({
    where: {
      userId,
      trustUnit: { status: "ACTIVE" },
    },
    select: {
      trustUnit: {
        select: {
          id: true,
          members: {
            select: {
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  handle: true,
                  photoUrl: true,
                  profile: { select: { isPublicInTree: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  return memberships.map((m) => ({
    id: m.trustUnit.id,
    members: m.trustUnit.members.map((member) => {
      const visibility = getVisibility(member.user.profile);
      return {
        handle: visibility === "public" ? getDisplayHandle(member.user) : null,
        displayName: visibility === "public" ? `${member.user.firstName} ${member.user.lastName}` : null,
        photoUrl: visibility === "public" ? member.user.photoUrl : null,
        visibility,
      };
    }),
  }));
}

/**
 * Get people invited by a user (one layer down)
 */
async function getInvitees(userId: string): Promise<LedgerInvitee[]> {
  const invitedUsers = await prisma.user.findMany({
    where: {
      invitedById: userId,
      status: "active",
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      handle: true,
      photoUrl: true,
      createdAt: true,
      profile: { select: { isPublicInTree: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const results: LedgerInvitee[] = [];

  for (const user of invitedUsers) {
    const visibility = getVisibility(user.profile);
    const trustUnitCount = await getTrustUnitCount(user.id);

    results.push({
      handle: visibility === "public" ? getDisplayHandle(user) : null,
      displayName: visibility === "public" ? `${user.firstName} ${user.lastName}` : null,
      photoUrl: visibility === "public" ? user.photoUrl : null,
      visibility,
      trustUnitCount,
      isDoxed: trustUnitCount >= DOXED_THRESHOLD,
      verifiedAt: user.createdAt.toISOString(),
    });
  }

  return results;
}

/**
 * Get full ledger profile for a user by handle
 */
export async function getLedgerProfile(handle: string): Promise<LedgerProfile | null> {
  const user = await findUserByHandle(handle);
  if (!user) return null;

  const visibility = getVisibility(user.profile);
  const trustUnitCount = await getTrustUnitCount(user.id);
  const networkSize = await getNetworkSize();

  const member: LedgerMember = {
    handle: visibility === "public" ? getDisplayHandle(user) : null,
    displayName: visibility === "public" ? `${user.firstName} ${user.lastName}` : null,
    photoUrl: visibility === "public" ? user.photoUrl : null,
    visibility,
    trustUnitCount,
    isDoxed: trustUnitCount >= DOXED_THRESHOLD,
    verifiedAt: user.createdAt.toISOString(),
    isFounder: user.isFounder,
  };

  const [lineage, trustUnits, invitees] = await Promise.all([
    getLineage(user.id),
    getUserTrustUnits(user.id),
    getInvitees(user.id),
  ]);

  return {
    member,
    lineage,
    trustUnits,
    invitees,
    networkSize,
  };
}

/**
 * Search for members by handle (public members only)
 */
export async function searchLedger(query: string, limit = 10): Promise<LedgerSearchResult[]> {
  if (!query || query.length < 2) return [];

  const users = await prisma.user.findMany({
    where: {
      status: "active",
      profile: { isPublicInTree: true },
      OR: [
        { firstName: { contains: query, mode: "insensitive" } },
        { lastName: { contains: query, mode: "insensitive" } },
        { handle: { contains: query, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      handle: true,
      photoUrl: true,
    },
    take: limit,
  });

  const results: LedgerSearchResult[] = [];

  for (const user of users) {
    const trustUnitCount = await getTrustUnitCount(user.id);
    results.push({
      handle: getDisplayHandle(user),
      displayName: `${user.firstName} ${user.lastName}`,
      photoUrl: user.photoUrl,
      isDoxed: trustUnitCount >= DOXED_THRESHOLD,
      trustUnitCount,
    });
  }

  return results;
}

/**
 * Get verification data for the public API (minimal, no private data)
 */
export async function getVerificationData(handle: string) {
  const user = await findUserByHandle(handle);
  if (!user) return null;

  const visibility = getVisibility(user.profile);
  const trustUnitCount = await getTrustUnitCount(user.id);
  const networkSize = await getNetworkSize();

  return {
    verified: true,
    isDoxed: trustUnitCount >= DOXED_THRESHOLD,
    trustUnitCount,
    networkSize,
    verifiedAt: user.createdAt.toISOString(),
    // Only include name if public
    displayName: visibility === "public" ? `${user.firstName} ${user.lastName}` : null,
  };
}
