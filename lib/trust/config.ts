/**
 * Trust System Configuration
 * 
 * Central configuration for the AMIHUMAN trust verification system.
 */

/**
 * Number of trust units required to reach "Doxed" (fully verified) status.
 * A trust unit is a triad: three people who each know and vouch for the other two.
 */
export const DOXED_THRESHOLD = 10;

/**
 * Verification status levels
 */
export type VerificationLevel = "in_progress" | "doxed";

/**
 * Get verification level based on trust unit count
 */
export function getVerificationLevel(trustUnitCount: number): VerificationLevel {
  return trustUnitCount >= DOXED_THRESHOLD ? "doxed" : "in_progress";
}

/**
 * Get display label for verification level
 */
export function getVerificationLabel(trustUnitCount: number): string {
  if (trustUnitCount >= DOXED_THRESHOLD) {
    return "Doxed";
  }
  return `In progress · ${trustUnitCount}/${DOXED_THRESHOLD} trust units`;
}

/**
 * Get progress percentage toward Doxed status
 */
export function getDoxedProgress(trustUnitCount: number): number {
  return Math.min(100, Math.round((trustUnitCount / DOXED_THRESHOLD) * 100));
}
