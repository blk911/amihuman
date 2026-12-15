import { prisma } from "@/lib/db/prisma";
import { isProtectedAdminEmail } from "@/lib/profile/connect";
import { inviteAdjacency, inviteDistance } from "@/lib/network/invite-graph";
import { inviteLabelFrom, inviteLetter, type InviteLabel } from "@/lib/universe/labels";
import { distinctTrustUnitCount, HUMAN_GUARANTEE_SEGMENTS, isVerifiedHuman } from "@/lib/universe/guarantee";
import { REACH_MAX_DEPTH } from "@/lib/universe/reach";

export type UniverseSeat = {
  id: string;
  name: string | null;
  photoUrl: string | null;
  letter: "F" | "T" | "W" | null;
  masked: boolean;
  unnamed: boolean;
  dotted: boolean;
  verified: boolean;
};

type Person = {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  email: string;
  invitedById: string | null;
  universeVisibility: string;
  relationship: string | null;
};

function trustAdjacency(rows: { userId: string; trustUnitId: string }[]): Map<string, Set<string>> {
  const byUnit = new Map<string, string[]>();
  for (const row of rows) {
    const list = byUnit.get(row.trustUnitId) ?? [];
    list.push(row.userId);
    byUnit.set(row.trustUnitId, list);
  }
  const adj = new Map<string, Set<string>>();
  for (const members of Array.from(byUnit.values())) {
    for (const a of members) {
      for (const b of members) {
        if (a === b) continue;
        const set = adj.get(a) ?? new Set<string>();
        set.add(b);
        adj.set(a, set);
      }
    }
  }
  return adj;
}

export async function verifiedIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.trustUnitMember.findMany({
    where: { userId: { in: ids } },
    select: { userId: true, trustUnit: { select: { members: { select: { userId: true } } } } },
  });
  const grouped = new Map<string, string[][]>();
  for (const row of rows) {
    const list = grouped.get(row.userId) ?? [];
    list.push(row.trustUnit.members.map((member) => member.userId).filter((id) => id !== row.userId));
    grouped.set(row.userId, list);
  }
  const verified = new Set<string>();
  for (const id of ids) {
    if (isVerifiedHuman(distinctTrustUnitCount(grouped.get(id) ?? []))) verified.add(id);
  }
  return verified;
}

export async function loadUniverse(viewerId: string, hubId: string) {
  const people = await prisma.user.findMany({
    where: { status: "active" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      photoUrl: true,
      email: true,
      invitedById: true,
      universeVisibility: true,
      relationship: true,
    },
  });
  const network = people.filter((person) => !isProtectedAdminEmail(person.email));
  const byId = new Map(network.map((person) => [person.id, person]));
  if (!byId.has(viewerId) || !byId.has(hubId)) return null;

  const memberships = await prisma.trustUnitMember.findMany({
    select: { userId: true, trustUnitId: true, trustUnit: { select: { members: { select: { userId: true } } } } },
  });
  const memberRows = memberships
    .filter((row) => byId.has(row.userId))
    .map((row) => ({ userId: row.userId, trustUnitId: row.trustUnitId }));
  const trustAdj = trustAdjacency(memberRows);
  const inviteAdj = inviteAdjacency(network);
  const reachAdj = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    const list = reachAdj.get(a) ?? [];
    if (!list.includes(b)) list.push(b);
    reachAdj.set(a, list);
  };
  for (const [id, list] of Array.from(inviteAdj.entries())) for (const next of list) link(id, next);
  for (const [id, set] of Array.from(trustAdj.entries())) for (const next of Array.from(set)) link(id, next);

  const depth = inviteDistance(viewerId, hubId, reachAdj);
  if (depth == null || depth > REACH_MAX_DEPTH) return { tooFar: true as const };

  const blocks = await prisma.profileConnectRequest.findMany({
    where: { status: "BLOCKED", OR: [{ requesterId: viewerId }, { targetId: viewerId }] },
    select: { requesterId: true, targetId: true },
  });
  const blocked = new Set(blocks.map((row) => (row.requesterId === viewerId ? row.targetId : row.requesterId)));

  const connections = await prisma.profileConnectRequest.findMany({
    where: { status: "ACCEPTED", OR: [{ requesterId: hubId }, { targetId: hubId }] },
    select: { requesterId: true, targetId: true },
  });
  const dotted = new Set(
    connections.map((row) => (row.requesterId === hubId ? row.targetId : row.requesterId)),
  );

  const viewerTies = new Set<string>([
    ...(inviteAdj.get(viewerId) ?? []),
    ...Array.from(trustAdj.get(viewerId) ?? []),
  ]);
  const viewerConnections = await prisma.profileConnectRequest.findMany({
    where: { status: "ACCEPTED", OR: [{ requesterId: viewerId }, { targetId: viewerId }] },
    select: { requesterId: true, targetId: true },
  });
  for (const row of viewerConnections) {
    viewerTies.add(row.requesterId === viewerId ? row.targetId : row.requesterId);
  }

  const level1 = new Set<string>([
    ...(inviteAdj.get(hubId) ?? []),
    ...Array.from(trustAdj.get(hubId) ?? []),
    ...Array.from(dotted),
  ]);
  level1.delete(hubId);

  const hubUnits = memberships.filter((row) => row.userId === hubId);
  const guarantee = Math.min(
    HUMAN_GUARANTEE_SEGMENTS,
    distinctTrustUnitCount(hubUnits.map((row) => row.trustUnit.members.map((member) => member.userId).filter((id) => byId.has(id)))),
  );

  const ids = [hubId, ...Array.from(level1)];
  const verified = await verifiedIds(ids.filter((id) => byId.has(id)));

  function present(person: Person): UniverseSeat {
    const fromViewer = inviteDistance(viewerId, person.id, reachAdj) ?? 99;
    const label: InviteLabel = inviteLabelFrom(person.relationship);
    const letter = inviteLetter(label);
    const mode = person.universeVisibility || "standard";
    const masked = mode === "level_1_2" && fromViewer > 2;
    const noTie = fromViewer > 1 && !viewerTies.has(person.id);
    const openNetwork = mode === "network" && fromViewer <= REACH_MAX_DEPTH;
    const unnamed = !masked && !openNetwork && noTie;
    return {
      id: person.id,
      name: masked || unnamed ? null : `${person.firstName} ${person.lastName}`.trim(),
      photoUrl: masked || unnamed ? null : person.photoUrl,
      letter,
      masked,
      unnamed,
      dotted: dotted.has(person.id),
      verified: verified.has(person.id),
    };
  }

  const hub = byId.get(hubId)!;
  const seats: UniverseSeat[] = [];
  for (const id of Array.from(level1)) {
    if (blocked.has(id) || !byId.has(id)) continue;
    const person = byId.get(id)!;
    const fromViewer = inviteDistance(viewerId, id, reachAdj);
    if (fromViewer == null || fromViewer > REACH_MAX_DEPTH) continue;
    seats.push(present(person));
  }

  return {
    tooFar: false as const,
    hub: {
      ...present(hub),
      name: `${hub.firstName} ${hub.lastName}`.trim(),
      photoUrl: hub.photoUrl,
      unnamed: false,
      masked: false,
      verified: verified.has(hub.id),
    },
    seats,
    guarantee: { filled: guarantee, verified: isVerifiedHuman(guarantee) },
    viewerId,
  };
}
