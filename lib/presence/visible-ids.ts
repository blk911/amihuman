import { prisma } from "@/lib/db/prisma";

/** People this viewer is allowed to see a presence dot for: self, chat peers, trust-unit mates, invite family. */
export async function presenceIdsVisibleTo(viewerId: string, requested: string[]): Promise<string[]> {
  const unique = Array.from(new Set(requested.filter(Boolean))).slice(0, 80);
  const allowed = new Set<string>();
  if (unique.includes(viewerId)) allowed.add(viewerId);
  const others = unique.filter((id) => id !== viewerId);
  if (others.length === 0) return Array.from(allowed);

  const [mine, myUnits, me] = await Promise.all([
    prisma.aihMsgParticipant.findMany({
      where: { userId: viewerId, status: "ACTIVE" },
      select: { conversationId: true },
    }),
    prisma.trustUnitMember.findMany({
      where: { userId: viewerId },
      select: { trustUnitId: true },
    }),
    prisma.user.findUnique({
      where: { id: viewerId },
      select: { invitedById: true },
    }),
  ]);

  const convIds = mine.map((row) => row.conversationId);
  const unitIds = myUnits.map((row) => row.trustUnitId);
  const familyOr: { id?: string; invitedById?: string }[] = [{ invitedById: viewerId }];
  if (me?.invitedById) {
    familyOr.push({ id: me.invitedById }, { invitedById: me.invitedById });
  }

  const [peers, unitPeers, family] = await Promise.all([
    convIds.length
      ? prisma.aihMsgParticipant.findMany({
          where: { conversationId: { in: convIds }, userId: { in: others }, status: "ACTIVE" },
          select: { userId: true },
        })
      : Promise.resolve([]),
    unitIds.length
      ? prisma.trustUnitMember.findMany({
          where: { trustUnitId: { in: unitIds }, userId: { in: others } },
          select: { userId: true },
        })
      : Promise.resolve([]),
    prisma.user.findMany({
      where: { id: { in: others }, OR: familyOr },
      select: { id: true },
    }),
  ]);

  for (const row of peers) allowed.add(row.userId);
  for (const row of unitPeers) allowed.add(row.userId);
  for (const row of family) allowed.add(row.id);
  return Array.from(allowed);
}
