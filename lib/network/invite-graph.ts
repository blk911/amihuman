export type InvitePerson = {
  id: string;
  firstName: string;
  lastName: string;
  invitedById: string | null;
};

export function inviteAdjacency(people: InvitePerson[]): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  const add = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    const list = adj.get(a) ?? [];
    if (!list.includes(b)) list.push(b);
    adj.set(a, list);
  };
  for (const person of people) {
    if (!adj.has(person.id)) adj.set(person.id, []);
    if (person.invitedById) {
      add(person.id, person.invitedById);
      add(person.invitedById, person.id);
    }
  }
  return adj;
}

/** Invite-graph distance. 1 means a direct inviter/invitee. Null if unreachable. */
export function inviteDistance(viewerId: string, targetId: string, adj: Map<string, string[]>): number | null {
  if (viewerId === targetId) return 0;
  const seen = new Set<string>([viewerId]);
  let frontier = [viewerId];
  let depth = 0;
  while (frontier.length > 0) {
    depth += 1;
    const next: string[] = [];
    for (const id of frontier) {
      for (const neighbor of adj.get(id) ?? []) {
        if (seen.has(neighbor)) continue;
        if (neighbor === targetId) return depth;
        seen.add(neighbor);
        next.push(neighbor);
      }
    }
    frontier = next;
  }
  return null;
}

/** Ids from viewer to target, inclusive. Null if no path. */
export function shortestInvitePath(viewerId: string, targetId: string, adj: Map<string, string[]>): string[] | null {
  if (viewerId === targetId) return [viewerId];
  const prev = new Map<string, string>();
  const seen = new Set<string>([viewerId]);
  let frontier = [viewerId];
  let found = false;
  while (frontier.length > 0 && !found) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const neighbor of adj.get(id) ?? []) {
        if (seen.has(neighbor)) continue;
        seen.add(neighbor);
        prev.set(neighbor, id);
        if (neighbor === targetId) {
          found = true;
          break;
        }
        next.push(neighbor);
      }
      if (found) break;
    }
    frontier = next;
  }
  if (!found) return null;
  const path = [targetId];
  let cursor = targetId;
  while (cursor !== viewerId) {
    const parent = prev.get(cursor);
    if (!parent) return null;
    path.push(parent);
    cursor = parent;
  }
  path.reverse();
  return path;
}

export function connectionPathLabel(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `Through ${names[0]}`;
  return `Through ${names.slice(0, -1).join(", ")}, then ${names[names.length - 1]}`;
}

export function countDescendants(children: { children: unknown[] }[]): number {
  let total = 0;
  const walk = (nodes: { children: unknown[] }[]) => {
    for (const node of nodes) {
      total += 1;
      walk(node.children as { children: unknown[] }[]);
    }
  };
  walk(children);
  return total;
}
