import { prisma } from "@/lib/db/prisma";
import { distinctTrustUnitCount } from "@/lib/universe/guarantee";
function isAdminAccount(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === "admin@amihuman.net";
}

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

export async function logUniverseEvent(actorId: string, kind: string, targetId?: string | null, detail?: string) {
  const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { email: true } });
  if (!actor || isAdminAccount(actor.email)) return;
  await prisma.universeEvent.create({
    data: { actorId, kind, targetId: targetId ?? null, detail: detail ?? null },
  });
}

export async function paceFor(userId: string): Promise<"normal" | "halved" | "frozen"> {
  const flags = await prisma.universeFlag.count({ where: { userId, active: true } });
  if (flags >= 2) return "frozen";
  if (flags === 1) return "halved";
  return "normal";
}

export function scaledLimit(base: number, pace: "normal" | "halved" | "frozen"): number {
  if (pace === "frozen") return 0;
  if (pace === "halved") return Math.max(1, Math.floor(base / 2));
  return base;
}

async function notifyInviter(aboutUserId: string) {
  const person = await prisma.user.findUnique({
    where: { id: aboutUserId },
    select: { firstName: true, invitedById: true, email: true },
  });
  if (!person?.invitedById || isAdminAccount(person.email)) return;
  await prisma.universeNotice.create({
    data: {
      userId: person.invitedById,
      aboutUserId,
      body: `${person.firstName} was limited on invites and requests.`,
    },
  });
}

export async function evaluateFlags(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user || isAdminAccount(user.email)) return;
  const sinceWeek = new Date(Date.now() - WEEK);
  const sinceBurst = new Date(Date.now() - 10 * 60 * 1000);
  const [events, blocks, connections, units, hops] = await Promise.all([
    prisma.universeEvent.findMany({
      where: { actorId: userId, createdAt: { gte: sinceWeek } },
      select: { kind: true },
    }),
    prisma.universeEvent.count({
      where: { kind: "request_block", targetId: userId, createdAt: { gte: sinceWeek } },
    }),
    prisma.profileConnectRequest.count({
      where: { status: "ACCEPTED", OR: [{ requesterId: userId }, { targetId: userId }] },
    }),
    prisma.trustUnitMember.findMany({
      where: { userId },
      select: { trustUnit: { select: { members: { select: { userId: true } } } } },
    }),
    prisma.universeEvent.count({
      where: { actorId: userId, kind: "hop", createdAt: { gte: sinceBurst } },
    }),
  ]);
  const sent = events.filter((event) => event.kind === "reach_sent" || event.kind === "request_sent").length;
  const negative = events.filter((event) => event.kind === "reach_decline" || event.kind === "request_ignore").length;
  const limitHits = events.filter((event) => event.kind === "limit_hit").length;
  const distinct = distinctTrustUnitCount(units.map((row) => row.trustUnit.members.map((member) => member.userId)));
  const reasons: string[] = [];
  if (sent >= 5 && negative / sent >= 0.6) reasons.push("High decline or ignore rate");
  if (blocks >= 3) reasons.push("Multiple blocks received");
  if (limitHits >= 3) reasons.push("Repeated limit hits");
  if (connections >= 8 && distinct <= 1) reasons.push("Many connections with few trust units");
  if (hops >= 8) reasons.push("Rapid universe hop chain");
  const existing = await prisma.universeFlag.findMany({
    where: { userId, active: true },
    select: { reason: true },
  });
  const have = new Set(existing.map((flag) => flag.reason));
  const fresh = reasons.filter((reason) => !have.has(reason));
  if (fresh.length === 0) return;
  await prisma.universeFlag.createMany({
    data: fresh.map((reason) => ({ userId, reason })),
  });
  await notifyInviter(userId);
}

export async function recordHop(viewerId: string, hubId: string): Promise<{ ok: boolean; delayMs: number; message?: string }> {
  if (viewerId === hubId) return { ok: true, delayMs: 0 };
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = await prisma.universeEvent.count({
    where: { actorId: viewerId, kind: "hop", createdAt: { gte: start } },
  });
  if (today >= 20) {
    await logUniverseEvent(viewerId, "limit_hit", hubId, "hop_cap");
    await evaluateFlags(viewerId);
    return { ok: false, delayMs: 0, message: "That's enough exploring for today." };
  }
  const burstStart = new Date(Date.now() - 10 * 60 * 1000);
  const burst = await prisma.universeEvent.count({
    where: { actorId: viewerId, kind: "hop", createdAt: { gte: burstStart } },
  });
  await logUniverseEvent(viewerId, "hop", hubId);
  const delayMs = burst >= 6 ? Math.min(2400, (burst - 5) * 400) : 0;
  if (burst >= 8) await evaluateFlags(viewerId);
  return { ok: true, delayMs };
}
