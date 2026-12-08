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
    // Get demo user IDs and demo trust unit IDs upfront
    const demoUsers = await prisma.user.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoUserIds = demoUsers.map(u => u.id);

    const demoTrustUnits = await prisma.trustUnit.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoTrustUnitIds = demoTrustUnits.map(tu => tu.id);

    // Get demo invite IDs
    const demoInvites = await prisma.invite.findMany({
      where: { isDemo: true },
      select: { id: true },
    });
    const demoInviteIds = demoInvites.map(i => i.id);

    if (demoUserIds.length === 0 && demoTrustUnitIds.length === 0 && demoInviteIds.length === 0) {
      return {
        success: true,
        membersDeleted: 0,
        invitesDeleted: 0,
        triadsDeleted: 0,
      };
    }

    // Run the entire clear in a transaction for atomicity
    const result = await prisma.$transaction(async (tx) => {
      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 1: Null out FKs on non-demo users pointing to demo users
      // ═══════════════════════════════════════════════════════════════════════
      
      // Null invitedById on non-demo users pointing to demo users
      if (demoUserIds.length > 0) {
        await tx.user.updateMany({
          where: {
            isDemo: false,
            invitedById: { in: demoUserIds },
          },
          data: { invitedById: null },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 2: Delete Msg Vault rows referencing demo users (Restrict FKs)
      // Order: governance events → messages → participants → notices → conversations
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoUserIds.length > 0) {
        // AihMsgGovernanceEvent — actorUserId is Restrict
        await tx.aihMsgGovernanceEvent.deleteMany({
          where: { actorUserId: { in: demoUserIds } },
        });

        // AihMsgMessage — authorId is Restrict
        await tx.aihMsgMessage.deleteMany({
          where: { authorId: { in: demoUserIds } },
        });

        // AihMsgParticipant — userId is Restrict
        await tx.aihMsgParticipant.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        // AihMsgNotice — userId is Cascade but let's be explicit
        await tx.aihMsgNotice.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        // AihMsgConversation — createdById is Restrict
        await tx.aihMsgConversation.deleteMany({
          where: { createdById: { in: demoUserIds } },
        });
      }

      // Also delete Msg Vault rows referencing demo trust units
      if (demoTrustUnitIds.length > 0) {
        // First get conversation IDs for demo trust units
        const convos = await tx.aihMsgConversation.findMany({
          where: { trustUnitId: { in: demoTrustUnitIds } },
          select: { id: true },
        });
        const convoIds = convos.map(c => c.id);

        if (convoIds.length > 0) {
          await tx.aihMsgGovernanceEvent.deleteMany({
            where: { conversationId: { in: convoIds } },
          });
          await tx.aihMsgMessage.deleteMany({
            where: { conversationId: { in: convoIds } },
          });
          await tx.aihMsgParticipant.deleteMany({
            where: { conversationId: { in: convoIds } },
          });
          await tx.aihMsgNotice.deleteMany({
            where: { conversationId: { in: convoIds } },
          });
          await tx.aihMsgConversation.deleteMany({
            where: { id: { in: convoIds } },
          });
        }
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 3: Delete AIH Safe activity rows (Restrict FKs)
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoUserIds.length > 0) {
        // AihActivityComment — authorId is Restrict
        await tx.aihActivityComment.deleteMany({
          where: { authorId: { in: demoUserIds } },
        });

        // AihActivityPost — authorId is Restrict
        await tx.aihActivityPost.deleteMany({
          where: { authorId: { in: demoUserIds } },
        });
      }

      // Delete activity posts on demo trust units
      if (demoTrustUnitIds.length > 0) {
        // First delete comments on those posts
        const postsOnDemoTU = await tx.aihActivityPost.findMany({
          where: { trustUnitId: { in: demoTrustUnitIds } },
          select: { id: true },
        });
        const postIds = postsOnDemoTU.map(p => p.id);
        if (postIds.length > 0) {
          await tx.aihActivityComment.deleteMany({
            where: { postId: { in: postIds } },
          });
        }
        await tx.aihActivityPost.deleteMany({
          where: { trustUnitId: { in: demoTrustUnitIds } },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 4: Delete AIH Safe governance rows (Restrict FKs)
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoUserIds.length > 0) {
        // AihApprovalRequest — requestorId and approverId are Restrict
        await tx.aihApprovalRequest.deleteMany({
          where: {
            OR: [
              { requestorId: { in: demoUserIds } },
              { approverId: { in: demoUserIds } },
            ],
          },
        });

        // AihGuardianRelationship — guardianUserId and childUserId are Restrict
        await tx.aihGuardianRelationship.deleteMany({
          where: {
            OR: [
              { guardianUserId: { in: demoUserIds } },
              { childUserId: { in: demoUserIds } },
            ],
          },
        });

        // AihFamilyUnitMember — userId is Restrict
        await tx.aihFamilyUnitMember.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        // AihFamilyUnit — createdByUserId is Restrict
        await tx.aihFamilyUnit.deleteMany({
          where: { createdByUserId: { in: demoUserIds } },
        });

        // AihPolicyProfile — userId is Cascade but be explicit
        await tx.aihPolicyProfile.deleteMany({
          where: { userId: { in: demoUserIds } },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 5: Delete Trust Unit related rows
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoTrustUnitIds.length > 0) {
        // AihTrustUnitMeta — trustUnitId is Restrict
        await tx.aihTrustUnitMeta.deleteMany({
          where: { trustUnitId: { in: demoTrustUnitIds } },
        });

        // TrustUnitMember for demo trust units (includes anchor's membership in demo units)
        await tx.trustUnitMember.deleteMany({
          where: { trustUnitId: { in: demoTrustUnitIds } },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 6: Delete user-related rows with Cascade (explicit for safety)
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoUserIds.length > 0) {
        // Trust graph — user relations
        await tx.trustUnitMember.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.trustUnitApproval.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.trustUnitRequestMember.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.trustUnitRequest.deleteMany({
          where: { createdById: { in: demoUserIds } },
        });

        await tx.connectionRequest.deleteMany({
          where: {
            OR: [
              { requesterId: { in: demoUserIds } },
              { targetId: { in: demoUserIds } },
            ],
          },
        });

        await tx.treeViewPreference.deleteMany({
          where: {
            OR: [
              { viewerId: { in: demoUserIds } },
              { targetId: { in: demoUserIds } },
            ],
          },
        });

        // Identity change workflow
        await tx.identityChangeAcknowledgment.deleteMany({
          where: { inviteeId: { in: demoUserIds } },
        });

        await tx.identityChangeRequest.deleteMany({
          where: { requesterId: { in: demoUserIds } },
        });

        // Social / feed
        await tx.like.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.comment.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.postVisibility.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.dashboardSpaceMember.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        // Studios
        await tx.studioBuilderDraft.deleteMany({
          where: { ownerUserId: { in: demoUserIds } },
        });

        await tx.studio.deleteMany({
          where: { ownerId: { in: demoUserIds } },
        });

        // Sessions and profiles
        await tx.session.deleteMany({
          where: { userId: { in: demoUserIds } },
        });

        await tx.profile.deleteMany({
          where: { userId: { in: demoUserIds } },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 7: Delete invite-related rows
      // ═══════════════════════════════════════════════════════════════════════
      
      if (demoInviteIds.length > 0) {
        // TrustUnitRequestPendingInvite — inviteId is Cascade
        await tx.trustUnitRequestPendingInvite.deleteMany({
          where: { inviteId: { in: demoInviteIds } },
        });

        // InviteResetRequest — inviteId is Cascade
        await tx.inviteResetRequest.deleteMany({
          where: { inviteId: { in: demoInviteIds } },
        });
      }

      // Also delete invite reset requests created by demo users
      if (demoUserIds.length > 0) {
        await tx.inviteResetRequest.deleteMany({
          where: { requesterId: { in: demoUserIds } },
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 8: Delete the demo trust units
      // ═══════════════════════════════════════════════════════════════════════
      
      const triadsDeleted = await tx.trustUnit.deleteMany({
        where: { isDemo: true },
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 9: Delete the demo invites
      // ═══════════════════════════════════════════════════════════════════════
      
      const invitesDeleted = await tx.invite.deleteMany({
        where: { isDemo: true },
      });

      // ═══════════════════════════════════════════════════════════════════════
      // PHASE 10: Finally delete the demo users
      // ═══════════════════════════════════════════════════════════════════════
      
      const membersDeleted = await tx.user.deleteMany({
        where: { isDemo: true },
      });

      return {
        membersDeleted: membersDeleted.count,
        invitesDeleted: invitesDeleted.count,
        triadsDeleted: triadsDeleted.count,
      };
    });

    return {
      success: true,
      ...result,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to clear demo data:", errorMessage, error);
    return {
      success: false,
      membersDeleted: 0,
      invitesDeleted: 0,
      triadsDeleted: 0,
      error: errorMessage,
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
