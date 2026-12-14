import { Redis } from "@upstash/redis";
import { prisma } from "@/lib/db/prisma";

export const PRESENCE_TTL_SECONDS = 120;
export const PRESENCE_ONLINE_MS = PRESENCE_TTL_SECONDS * 1000;

const ADMIN_ROLES = ["founder", "admin"] as const;

export function isPresenceAdminRole(role: string | null | undefined): boolean {
  return role === "founder" || role === "admin";
}

function presenceKey(userId: string): string {
  return `presence:${userId}`;
}

/** Null when neither Upstash pair is set. Does not throw. */
export function presenceRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export function presenceUsesRedis(): boolean {
  return presenceRedis() !== null;
}

/** Record a visible-tab heartbeat. Admin accounts are never written. */
export async function touchPresence(userId: string, role: string | null | undefined): Promise<void> {
  if (isPresenceAdminRole(role)) return;
  const redis = presenceRedis();
  if (redis) {
    await redis.set(presenceKey(userId), "1", { ex: PRESENCE_TTL_SECONDS });
    return;
  }
  await prisma.user.update({
    where: { id: userId },
    data: { lastSeenAt: new Date() },
  });
}

/** Online user ids among `ids`. Admin accounts are never reported online. */
export async function onlineAmong(ids: string[]): Promise<Set<string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return new Set();

  const people = await prisma.user.findMany({
    where: { id: { in: unique }, role: { notIn: [...ADMIN_ROLES] } },
    select: { id: true, lastSeenAt: true },
  });
  if (people.length === 0) return new Set();

  const redis = presenceRedis();
  if (redis) {
    const keys = people.map((person) => presenceKey(person.id));
    const values = await redis.mget<string[]>(...keys);
    const online = new Set<string>();
    people.forEach((person, index) => {
      if (values[index] != null) online.add(person.id);
    });
    return online;
  }

  const cutoff = Date.now() - PRESENCE_ONLINE_MS;
  return new Set(
    people
      .filter((person) => person.lastSeenAt != null && person.lastSeenAt.getTime() >= cutoff)
      .map((person) => person.id),
  );
}
