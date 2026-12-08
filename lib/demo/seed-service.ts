/**
 * Demo Network Seed Service
 * 
 * Creates and clears demo data in the database.
 * All demo records are marked with isDemo: true for safe bulk deletion.
 * 
 * The demo network attaches UNDER a real anchor user (default: blk911).
 * The anchor user is added to demo triads but is NOT marked as demo.
 */

import { prisma } from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth";
import {
  DEMO_MEMBERS,
  DEMO_TRIADS,
  DEMO_SCENARIOS,
  demoHandle,
  DEFAULT_ANCHOR_HANDLE,
  ANCHOR_PLACEHOLDER,
  type DemoScenario,
} from "./seed-data";

const DEMO_PASSWORD = "demo-password-not-for-login";

export interface SeedResult {
  success: boolean;
  membersCreated: number;
  triadsCreated: number;
  invitesCreated: number;
  scenariosCreated: number;
  anchorHandle: string;
  anchorTrustUnits: number;
  error?: string;
}

export interface ClearResult {
  success: boolean;
  membersDeleted: number;
  invitesDeleted: number;
  triadsDeleted: number;
  error?: string;
}

export interface DemoStats {
  memberCount: number;
  triadCount: number;
  inviteCount: number;
  anchorHandle: string | null;
  anchorTrustUnits: number;
  scenarios: Array<{
    id: string;
    label: string;
    description: string;
    type: string;
    ledgerUrl?: string;
  }>;
}

export interface AnchorCheckResult {
  exists: boolean;
  userId?: string;
  handle: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}

/**
 * Find anchor user by handle (email prefix before @) or by exact email match
 */
export async function findAnchorUser(handle: string): Promise<AnchorCheckResult> {
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { startsWith: `${handle}@` } },
        { email: handle },
      ],
      isDemo: false,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
    },
  });

  if (!user) {
    return { exists: false, handle };
  }

  return {
    exists: true,
    userId: user.id,
    handle,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
  };
}

export async function getDemoStats(): Promise<DemoStats> {
  const [memberCount, triadCount, inviteCount] = await Promise.all([
    prisma.user.count({ where: { isDemo: true } }),
    prisma.trustUnit.count({ where: { isDemo: true } }),
    prisma.invite.count({ where: { isDemo: true } }),
  ]);

  let anchorHandle: string | null = null;
  let anchorTrustUnits = 0;

  if (memberCount > 0) {
    const anchor = await findAnchorUser(DEFAULT_ANCHOR_HANDLE);
    if (anchor.exists && anchor.userId) {
      anchorHandle = DEFAULT_ANCHOR_HANDLE;
      anchorTrustUnits = await prisma.trustUnitMember.count({
        where: {
          userId: anchor.userId,
          trustUnit: { status: "ACTIVE" },
        },
      });
    }
  }

  const scenarios = DEMO_SCENARIOS.map(s => {
    let ledgerUrl: string | undefined;
    if (s.relatedHandle) {
      ledgerUrl = `/ledger/${s.relatedHandle}`;
    }
    return {
      id: s.id,
      label: s.label,
      description: s.description,
      type: s.type,
      ledgerUrl,
    };
  });

  return { memberCount, triadCount, inviteCount, anchorHandle, anchorTrustUnits, scenarios };
}

export async function clearDemoData(): Promise<ClearResult> {
  try {
    await prisma.trustUnitMember.deleteMany({
      where: { trustUnit: { isDemo: true } },
    });
    
    const triadsDeleted = await prisma.trustUnit.deleteMany({ where: { isDemo: true } });
    const invitesDeleted = await prisma.invite.deleteMany({ where: { isDemo: true } });
    
    await prisma.profile.deleteMany({ where: { user: { isDemo: true } } });
    await prisma.session.deleteMany({ where: { user: { isDemo: true } } });
    
    const membersDeleted = await prisma.user.deleteMany({ where: { isDemo: true } });

    return {
      success: true,
      membersDeleted: membersDeleted.count,
      invitesDeleted: invitesDeleted.count,
      triadsDeleted: triadsDeleted.count,
    };
  } catch (error) {
    console.error("Failed to clear demo data:", error);
    return {
      success: false,
      membersDeleted: 0,
      invitesDeleted: 0,
      triadsDeleted: 0,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export async function loadDemoNetwork(adminId: string, anchorHandle: string = DEFAULT_ANCHOR_HANDLE): Promise<SeedResult> {
  const anchor = await findAnchorUser(anchorHandle);
  
  if (!anchor.exists || !anchor.userId) {
    return {
      success: false,
      membersCreated: 0,
      triadsCreated: 0,
      invitesCreated: 0,
      scenariosCreated: 0,
      anchorHandle,
      anchorTrustUnits: 0,
      error: `Anchor member "${anchorHandle}" not found. Invite and register ${anchorHandle} first, then load the demo network.`,
    };
  }

  try {
    await clearDemoData();

    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const handleToUserId = new Map<string, string>();
    
    handleToUserId.set(ANCHOR_PLACEHOLDER, anchor.userId);
    
    let membersCreated = 0;
    let triadsCreated = 0;
    let invitesCreated = 0;
    let scenariosCreated = 0;

    const sortedMembers = [...DEMO_MEMBERS].sort((a, b) => a.layer - b.layer);

    for (const member of sortedMembers) {
      let invitedById: string | undefined;
      
      if (member.invitedByHandle === ANCHOR_PLACEHOLDER) {
        invitedById = anchor.userId;
      } else if (member.invitedByHandle) {
        invitedById = handleToUserId.get(member.invitedByHandle);
      }

      const user = await prisma.user.create({
        data: {
          email: member.email,
          passwordHash,
          firstName: member.firstName,
          lastName: member.lastName,
          role: "member",
          status: "active",
          isDemo: true,
          invitedById,
          profile: {
            create: {
              isPublicInTree: member.isPublicInTree,
              bio: `Demo member at layer ${member.layer}`,
            },
          },
        },
      });

      handleToUserId.set(member.handle, user.id);
      membersCreated++;

      if (invitedById) {
        await prisma.invite.create({
          data: {
            senderId: invitedById,
            recipientEmail: member.email,
            status: "REGISTERED",
            isDemo: true,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            acceptedAt: new Date(),
          },
        });
        invitesCreated++;
      }
    }

    for (const triad of DEMO_TRIADS) {
      const memberIds = triad.memberHandles.map(h => handleToUserId.get(h)).filter(Boolean) as string[];
      
      if (memberIds.length === 3) {
        const hasRealUser = memberIds.includes(anchor.userId);
        
        await prisma.trustUnit.create({
          data: {
            isDemo: true,
            status: "ACTIVE",
            members: {
              create: memberIds.map(userId => ({ userId })),
            },
          },
        });
        triadsCreated++;
      }
    }

    for (const scenario of DEMO_SCENARIOS) {
      switch (scenario.type) {
        case "failed_challenge":
          await prisma.invite.create({
            data: {
              senderId: handleToUserId.get(demoHandle("maya-chen"))!,
              recipientEmail: scenario.relatedEmail!,
              status: "EXPIRED",
              attempts: 3,
              maxAttempts: 3,
              isDemo: true,
              expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          });
          invitesCreated++;
          scenariosCreated++;
          break;

        case "pending_invite":
          await prisma.invite.create({
            data: {
              senderId: handleToUserId.get(demoHandle("james-taylor"))!,
              recipientEmail: scenario.relatedEmail!,
              status: "PENDING",
              isDemo: true,
              expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
            },
          });
          invitesCreated++;
          scenariosCreated++;
          break;

        case "expired_invite":
          await prisma.invite.create({
            data: {
              senderId: handleToUserId.get(demoHandle("sofia-patel"))!,
              recipientEmail: scenario.relatedEmail!,
              status: "EXPIRED",
              attempts: 0,
              isDemo: true,
              expiresAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
            },
          });
          invitesCreated++;
          scenariosCreated++;
          break;

        case "incomplete_triad":
        case "low_diversity":
        case "revoked_vouch":
          scenariosCreated++;
          break;
      }
    }

    const anchorTrustUnits = await prisma.trustUnitMember.count({
      where: {
        userId: anchor.userId,
        trustUnit: { status: "ACTIVE" },
      },
    });

    return {
      success: true,
      membersCreated,
      triadsCreated,
      invitesCreated,
      scenariosCreated,
      anchorHandle,
      anchorTrustUnits,
    };
  } catch (error) {
    console.error("Failed to load demo network:", error);
    return {
      success: false,
      membersCreated: 0,
      triadsCreated: 0,
      invitesCreated: 0,
      scenariosCreated: 0,
      anchorHandle,
      anchorTrustUnits: 0,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
