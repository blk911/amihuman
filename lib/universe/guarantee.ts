/**
 * Count trust units so a reshuffle of the same people cannot fill the rim.
 * A unit counts only when it adds at least one person not already counted.
 */
export function distinctTrustUnitCount(units: string[][]): number {
  const sorted = units
    .map((unit) => Array.from(new Set(unit.filter(Boolean))))
    .filter((unit) => unit.length > 0)
    .sort((a, b) => a.length - b.length);
  const seen = new Set<string>();
  let count = 0;
  for (const unit of sorted) {
    if (!unit.some((id) => !seen.has(id))) continue;
    count += 1;
    for (const id of unit) seen.add(id);
  }
  return count;
}

export const HUMAN_GUARANTEE_SEGMENTS = 10;

export function isVerifiedHuman(distinctUnits: number): boolean {
  return distinctUnits >= HUMAN_GUARANTEE_SEGMENTS;
}
