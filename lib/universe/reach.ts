import { prisma } from "@/lib/db/prisma";
import { isProtectedAdminEmail } from "@/lib/profile/connect";
import { inviteAdjacency, inviteDistance } from "@/lib/network/invite-graph";
import { evaluateFlags, logUniverseEvent, paceFor, scaledLimit } from "@/lib/universe/watch";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const NINETY = 90 * 24 * 60 * 60 * 1000;
const REACH_BASE = 3;
export const REACH_MAX_DEPTH = 7;

export class ReachError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function trustEdges(userIds: string[]): Promise<Map<string, string[]>> {
  const rows = await prisma.trustUnitMember.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, trustUnitId: true },
  });
  const byUnit = new Map<string, string[]>();
  for (const row of rows) {
    const list = byUnit.get(row.trustUnitId) ?? [];
    list.push(row.userId);
    byUnit.set(row.trustUnitId, list);
  }
  const adj = new Map<string, string[]>();
  for (const members of Array.from(byUnit.values())) {
    for (const a of members) {
      for (const b of members) {
        if (a === b) continue;
        const list = adj.get(a) ?? [];
        if (!list.includes(b)) list.push(b);
        adj.set(a, list);
      }
    }
  }
  return adj;
}

function mergeAdj(a: Map<string, string[]>, b: Map<string, string[]>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (from: string, to: string) => {
    const list = out.get(from) ?? [];
    if (!list.includes(to)) list.push(to);
    out.set(from, list);
  };
  for (const [id, list] of Array.from(a.entries())) for (const next of list) add(id, next);
  for (const [id, list] of Array.from(b.entries())) for (const next of list) add(id, next);
  return out;
}

export async function createReachInvite(senderId: string, bridgeId: string, recipientId: string) {
  if (senderId === recipientId || senderId === bridgeId || bridgeId === recipientId) {
    throw new ReachError("Pick someone in another member's universe.", 400);
  }
  const people = await prisma.user.findMany({
    where: { id: { in: [senderId, bridgeId, recipientId] } },
    select: { id: true, email: true, status: true },
  });
  if (people.length !== 3 || people.some((person) => person.status !== "active")) {
    throw new ReachError("Member not found.", 404);
  }
  if (people.some((person) => isProtectedAdminEmail(person.email))) {
    throw new ReachError("That account can't be part of a reach invite.", 403);
  }
  const pace = await paceFor(senderId);
  if (pace === "frozen") throw new ReachError("Reach invites are paused on this account.", 403);
  const all = await prisma.user.findMany({
    where: { status: "active" },
    select: { id: true, firstName: true, lastName: true, invitedById: true, email: true },
  });
  const network = all.filter((person) => !isProtectedAdminEmail(person.email));
  const inviteAdj = inviteAdjacency(network);
  const trustAdj = await trustEdges(network.map((person) => person.id));
  const adj = mergeAdj(inviteAdj, trustAdj);
  const depth = inviteDistance(senderId, recipientId, adj);
  if (depth == null || depth > REACH_MAX_DEPTH || depth < 1) {
    throw new ReachError("That person is outside your 7-level reach.", 403);
  }
  if (inviteDistance(bridgeId, recipientId, adj) !== 1) {
    throw new ReachError("Reach invites go through the person whose universe you are in.", 400);
  }
  const since = new Date(Date.now() - WEEK);
  const sent = await prisma.reachInvite.count({ where: { senderId, createdAt: { gte: since } } });
  const cap = scaledLimit(REACH_BASE, pace);
  if (sent >= cap) {
    await logUniverseEvent(senderId, "limit_hit", recipientId, "reach");
    await evaluateFlags(senderId);
    throw new ReachError(`You can send ${cap} reach invite${cap === 1 ? "" : "s"} each 7 days.`, 429);
  }
  const open = await prisma.reachInvite.findFirst({
    where: {
      status: "PENDING",
      expiresAt: { gt: new Date() },
      OR: [
        { senderId, recipientId },
        { senderId: recipientId, recipientId: senderId },
      ],
    },
  });
  if (open) throw new ReachError("A reach invite is already open with this person.", 409);
  const declined = await prisma.reachInvite.findFirst({
    where: { senderId, recipientId, status: "DECLINED", decidedAt: { gte: new Date(Date.now() - NINETY) } },
  });
  if (declined) throw new ReachError("You can't reach this person again yet.", 403);
  const row = await prisma.reachInvite.create({
    data: {
      senderId,
      bridgeId,
      recipientId,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    },
  });
  await logUniverseEvent(senderId, "reach_sent", recipientId, bridgeId);
  return row.id;
}

export async function decideReachInvite(actorId: string, inviteId: string, action: "accept" | "decline") {
  await prisma.reachInvite.updateMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED", decidedAt: new Date() },
  });
  const row = await prisma.reachInvite.findFirst({
    where: { id: inviteId, recipientId: actorId, status: "PENDING", expiresAt: { gt: new Date() } },
  });
  if (!row) throw new ReachError("Invite not found.", 404);
  if (action === "decline") {
    await prisma.reachInvite.update({
      where: { id: row.id },
      data: { status: "DECLINED", decidedAt: new Date() },
    });
    await logUniverseEvent(actorId, "reach_decline", row.senderId);
    await evaluateFlags(row.senderId);
    return;
  }
  await prisma.$transaction(async (tx) => {
    await tx.reachInvite.update({
      where: { id: row.id },
      data: { status: "ACCEPTED", decidedAt: new Date() },
    });
    const members = [row.senderId, row.bridgeId, row.recipientId];
    const existing = await tx.trustUnit.findMany({
      where: { members: { every: { userId: { in: members } } } },
      select: { id: true, members: { select: { userId: true } } },
    });
    const already = existing.some((unit) => {
      const ids = new Set(unit.members.map((member) => member.userId));
      return ids.size === 3 && members.every((id) => ids.has(id));
    });
    if (!already) {
      await tx.trustUnit.create({
        data: {
          status: "ACTIVE",
          members: { create: members.map((userId) => ({ userId })) },
        },
      });
    }
    const sender = await tx.user.findUnique({ where: { id: row.senderId }, select: { firstName: true } });
    await tx.universeNotice.create({
      data: {
        userId: row.bridgeId,
        aboutUserId: row.senderId,
        body: `${sender?.firstName ?? "Someone"} reached through you and formed a trust unit.`,
      },
    });
  });
  await logUniverseEvent(actorId, "reach_accept", row.senderId);
}
