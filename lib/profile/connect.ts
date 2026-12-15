import { prisma } from "@/lib/db/prisma";
import { evaluateFlags, logUniverseEvent, paceFor, scaledLimit } from "@/lib/universe/watch";
import {
  connectionPathLabel,
  inviteAdjacency,
  inviteDistance,
  shortestInvitePath,
  type InvitePerson,
} from "@/lib/network/invite-graph";

export const ADMIN_ACCOUNT_EMAIL = "admin@amihuman.net";
export const CONNECT_NOTE_MAX = 140;
export const CONNECT_MAX_DEPTH = 4;
export const CONNECT_DAILY_LIMIT = 5;
export const CONNECT_IGNORE_MS = 90 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ConnectRequestState = "none" | "requested" | "friends" | "blocked" | "too_far";

export function isProtectedAdminEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === ADMIN_ACCOUNT_EMAIL;
}

type PairRow = {
  id: string;
  requesterId: string;
  targetId: string;
  status: "PENDING" | "ACCEPTED" | "IGNORED" | "BLOCKED" | "REMOVED";
  decidedAt: Date | null;
  createdAt: Date;
  note: string | null;
};

async function pairRows(a: string, b: string): Promise<PairRow[]> {
  return prisma.profileConnectRequest.findMany({
    where: {
      OR: [
        { requesterId: a, targetId: b },
        { requesterId: b, targetId: a },
      ],
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function isBlockedPair(a: string, b: string): Promise<boolean> {
  const rows = await pairRows(a, b);
  return rows.some((row) => row.status === "BLOCKED");
}

export async function areAcceptedFriends(a: string, b: string): Promise<boolean> {
  if (await isBlockedPair(a, b)) return false;
  const rows = await pairRows(a, b);
  return rows.some((row) => row.status === "ACCEPTED");
}

export async function acceptedFriendIds(userId: string): Promise<string[]> {
  const rows = await prisma.profileConnectRequest.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ requesterId: userId }, { targetId: userId }],
    },
    select: { requesterId: true, targetId: true },
  });
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.requesterId === userId ? row.targetId : row.requesterId);
  }
  const blocked = await prisma.profileConnectRequest.findMany({
    where: {
      status: "BLOCKED",
      OR: [{ requesterId: userId }, { targetId: userId }],
    },
    select: { requesterId: true, targetId: true },
  });
  for (const row of blocked) {
    ids.delete(row.requesterId === userId ? row.targetId : row.requesterId);
  }
  return Array.from(ids);
}

async function shareTrustUnit(a: string, b: string): Promise<boolean> {
  const mine = await prisma.trustUnitMember.findMany({
    where: { userId: a },
    select: { trustUnitId: true },
  });
  if (mine.length === 0) return false;
  const hit = await prisma.trustUnitMember.findFirst({
    where: { userId: b, trustUnitId: { in: mine.map((row) => row.trustUnitId) } },
    select: { id: true },
  });
  return !!hit;
}

async function invitePeople(): Promise<InvitePerson[]> {
  return prisma.user.findMany({
    where: { status: "active" },
    select: { id: true, firstName: true, lastName: true, invitedById: true },
  });
}

export async function invitePathBetween(viewerId: string, memberId: string): Promise<{
  distance: number | null;
  label: string;
  names: string[];
}> {
  const people = await invitePeople();
  const adj = inviteAdjacency(people);
  const distance = inviteDistance(viewerId, memberId, adj);
  const ids = shortestInvitePath(viewerId, memberId, adj);
  const byId = new Map(people.map((person) => [person.id, person]));
  const names = (ids ?? [])
    .slice(1, -1)
    .map((id) => {
      const person = byId.get(id);
      return person ? `${person.firstName} ${person.lastName}`.trim() : "";
    })
    .filter(Boolean);
  return { distance, label: connectionPathLabel(names), names };
}

function requestStateForViewer(viewerId: string, rows: PairRow[], distance: number | null): ConnectRequestState {
  if (rows.some((row) => row.status === "BLOCKED")) return "blocked";
  if (rows.some((row) => row.status === "ACCEPTED")) return "friends";
  const pending = rows.find((row) => row.status === "PENDING" && row.requesterId === viewerId);
  if (pending) return "requested";
  const ignored = rows.find((row) => row.status === "IGNORED" && row.requesterId === viewerId);
  if (ignored?.decidedAt && Date.now() - ignored.decidedAt.getTime() < CONNECT_IGNORE_MS) return "requested";
  if (distance == null || distance > CONNECT_MAX_DEPTH) return "too_far";
  return "none";
}

export async function accessMap(viewerId: string, memberIds: string[]) {
  const people = await prisma.user.findMany({
    where: { status: "active" },
    select: { id: true, firstName: true, lastName: true, invitedById: true, email: true },
  });
  const adj = inviteAdjacency(people);
  const byId = new Map(people.map((person) => [person.id, person]));
  const viewer = byId.get(viewerId);
  const rows = await prisma.profileConnectRequest.findMany({
    where: {
      OR: [
        { requesterId: viewerId, targetId: { in: memberIds } },
        { targetId: viewerId, requesterId: { in: memberIds } },
      ],
    },
  });
  const grouped = new Map<string, PairRow[]>();
  for (const row of rows) {
    const other = row.requesterId === viewerId ? row.targetId : row.requesterId;
    const list = grouped.get(other) ?? [];
    list.push(row);
    grouped.set(other, list);
  }
  const myUnits = await prisma.trustUnitMember.findMany({
    where: { userId: viewerId },
    select: { trustUnitId: true },
  });
  const mates = myUnits.length
    ? await prisma.trustUnitMember.findMany({
        where: { trustUnitId: { in: myUnits.map((row) => row.trustUnitId) }, userId: { in: memberIds } },
        select: { userId: true },
      })
    : [];
  const mateSet = new Set(mates.map((row) => row.userId));
  const map = new Map<string, { full: boolean; pathLabel: string; requestState: ConnectRequestState; canRequest: boolean }>();
  for (const id of memberIds) {
    if (id === viewerId) {
      map.set(id, { full: true, pathLabel: "", requestState: "none", canRequest: false });
      continue;
    }
    const member = byId.get(id);
    const pair = grouped.get(id) ?? [];
    const distance = inviteDistance(viewerId, id, adj);
    const pathIds = shortestInvitePath(viewerId, id, adj) ?? [];
    const names = pathIds.slice(1, -1).map((pid) => {
      const person = byId.get(pid);
      return person ? `${person.firstName} ${person.lastName}`.trim() : "";
    }).filter(Boolean);
    const direct = viewer?.invitedById === id || member?.invitedById === viewerId;
    const blocked = pair.some((row) => row.status === "BLOCKED");
    const friends = pair.some((row) => row.status === "ACCEPTED") && !blocked;
    const shared = pair.some(
      (row) => row.requesterId === id && row.targetId === viewerId && (row.status === "PENDING" || row.status === "IGNORED" || row.status === "ACCEPTED"),
    );
    const full = direct || mateSet.has(id) || friends || shared;
    const requestState = requestStateForViewer(viewerId, pair, distance);
    const protectedPair = isProtectedAdminEmail(viewer?.email) || isProtectedAdminEmail(member?.email);
    const canRequest = !full && !protectedPair && requestState === "none" && distance != null && distance > 0 && distance <= CONNECT_MAX_DEPTH;
    map.set(id, { full, pathLabel: connectionPathLabel(names), requestState, canRequest });
  }
  return map;
}

export async function profileAccess(viewerId: string, memberId: string): Promise<{
  full: boolean;
  pathLabel: string;
  distance: number | null;
  requestState: ConnectRequestState;
  canRequest: boolean;
}> {
  if (viewerId === memberId) {
    return { full: true, pathLabel: "", distance: 0, requestState: "none", canRequest: false };
  }
  const [viewer, member, rows, trust, path] = await Promise.all([
    prisma.user.findUnique({ where: { id: viewerId }, select: { id: true, email: true, invitedById: true } }),
    prisma.user.findUnique({ where: { id: memberId }, select: { id: true, email: true, invitedById: true } }),
    pairRows(viewerId, memberId),
    shareTrustUnit(viewerId, memberId),
    invitePathBetween(viewerId, memberId),
  ]);
  if (!viewer || !member) {
    return { full: false, pathLabel: "", distance: null, requestState: "too_far", canRequest: false };
  }
  const direct = viewer.invitedById === member.id || member.invitedById === viewer.id;
  const friends = rows.some((row) => row.status === "ACCEPTED") && !rows.some((row) => row.status === "BLOCKED");
  const sharedWithViewer = rows.some(
    (row) =>
      row.requesterId === memberId &&
      row.targetId === viewerId &&
      (row.status === "PENDING" || row.status === "IGNORED" || row.status === "ACCEPTED"),
  );
  const full = direct || trust || friends || sharedWithViewer;
  const requestState = requestStateForViewer(viewerId, rows, path.distance);
  const protectedPair = isProtectedAdminEmail(viewer.email) || isProtectedAdminEmail(member.email);
  const canRequest = !full && !protectedPair && requestState === "none" && path.distance != null && path.distance <= CONNECT_MAX_DEPTH && path.distance > 0;
  return { full, pathLabel: path.label, distance: path.distance, requestState, canRequest };
}

export async function createConnectRequest(requesterId: string, targetId: string, note: string | null): Promise<void> {
  if (requesterId === targetId) throw new ConnectError("You can't request yourself.", 400);
  const [requester, target] = await Promise.all([
    prisma.user.findUnique({ where: { id: requesterId }, select: { id: true, email: true, status: true } }),
    prisma.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, status: true } }),
  ]);
  if (!requester || !target || target.status !== "active") throw new ConnectError("Member not found.", 404);
  if (isProtectedAdminEmail(requester.email) || isProtectedAdminEmail(target.email)) {
    throw new ConnectError("That account can't be part of a connect request.", 403);
  }
  const access = await profileAccess(requesterId, targetId);
  if (access.requestState === "blocked") throw new ConnectError("You can't request this person.", 403);
  if (access.requestState === "friends" || access.full) throw new ConnectError("You can already see this profile.", 409);
  if (access.requestState === "requested") throw new ConnectError("You already requested this person.", 409);
  if (access.requestState === "too_far" || access.distance == null || access.distance > CONNECT_MAX_DEPTH) {
    throw new ConnectError("You can only request someone within 4 levels of you.", 403);
  }
  const pace = await paceFor(requesterId);
  if (pace === "frozen") throw new ConnectError("Requests are paused on this account.", 403);
  const since = new Date(Date.now() - DAY_MS);
  const sent = await prisma.profileConnectRequest.count({
    where: { requesterId, createdAt: { gte: since } },
  });
  const cap = scaledLimit(CONNECT_DAILY_LIMIT, pace);
  if (sent >= cap) {
    await logUniverseEvent(requesterId, "limit_hit", targetId, "request");
    await evaluateFlags(requesterId);
    throw new ConnectError(`You can send ${cap} requests in 24 hours.`, 429);
  }
  const pending = await prisma.profileConnectRequest.findFirst({
    where: {
      status: "PENDING",
      OR: [
        { requesterId, targetId },
        { requesterId: targetId, targetId: requesterId },
      ],
    },
  });
  if (pending) throw new ConnectError("A request is already waiting between you.", 409);
  await prisma.profileConnectRequest.create({
    data: { requesterId, targetId, note: note || null, status: "PENDING" },
  });
  await logUniverseEvent(requesterId, "request_sent", targetId);
}

export class ConnectError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function incomingPending(targetId: string, requestId: string) {
  const row = await prisma.profileConnectRequest.findFirst({
    where: { id: requestId, targetId, status: "PENDING" },
  });
  if (!row) throw new ConnectError("Request not found.", 404);
  return row;
}

export async function acceptConnectRequest(actorId: string, requestId: string): Promise<void> {
  const row = await incomingPending(actorId, requestId);
  if (isProtectedAdminEmail((await prisma.user.findUnique({ where: { id: actorId }, select: { email: true } }))?.email)) {
    throw new ConnectError("That account can't be part of a connect request.", 403);
  }
  await prisma.profileConnectRequest.update({
    where: { id: row.id },
    data: { status: "ACCEPTED", decidedAt: new Date() },
  });
  await logUniverseEvent(actorId, "request_accept", row.requesterId);
}

export async function ignoreConnectRequest(actorId: string, requestId: string): Promise<void> {
  const row = await incomingPending(actorId, requestId);
  await prisma.profileConnectRequest.update({
    where: { id: row.id },
    data: { status: "IGNORED", decidedAt: new Date() },
  });
  await logUniverseEvent(actorId, "request_ignore", row.requesterId);
  await evaluateFlags(row.requesterId);
}

export async function blockConnectRequest(actorId: string, requestId: string): Promise<void> {
  const row = await incomingPending(actorId, requestId);
  await prisma.profileConnectRequest.update({
    where: { id: row.id },
    data: { status: "BLOCKED", decidedAt: new Date() },
  });
  await logUniverseEvent(actorId, "request_block", row.requesterId);
  await evaluateFlags(row.requesterId);
}

export async function removeFriendship(actorId: string, otherId: string): Promise<void> {
  const row = await prisma.profileConnectRequest.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: actorId, targetId: otherId },
        { requesterId: otherId, targetId: actorId },
      ],
    },
  });
  if (!row) throw new ConnectError("You are not friends.", 404);
  await prisma.profileConnectRequest.update({
    where: { id: row.id },
    data: { status: "REMOVED", decidedAt: new Date() },
  });
}

export async function listIncomingRequests(targetId: string) {
  const rows = await prisma.profileConnectRequest.findMany({
    where: { targetId, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    include: {
      requester: { select: { id: true, firstName: true, lastName: true, photoUrl: true, email: true } },
    },
  });
  const visible = [];
  for (const row of rows) {
    if (isProtectedAdminEmail(row.requester.email)) continue;
    const path = await invitePathBetween(targetId, row.requester.id);
    visible.push({
      id: row.id,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
      pathLabel: path.label,
      requester: {
        id: row.requester.id,
        firstName: row.requester.firstName,
        lastName: row.requester.lastName,
        photoUrl: row.requester.photoUrl,
      },
    });
  }
  return visible;
}
