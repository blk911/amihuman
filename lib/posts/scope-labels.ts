import type { DashboardPostScope } from "@prisma/client";

const LABELS: Record<DashboardPostScope, string> = {
  FAMILY: "Everyone",
  BUSINESS: "Business",
  CLUB: "Club",
  CHURCH: "Church",
  PRIVATE: "Private",
};

export function postScopeShareLabel(scope: DashboardPostScope | string): string {
  return LABELS[scope as DashboardPostScope] ?? "Shared";
}

/**
 * Who can see a post. FAMILY with no recipient rows is the network-wide
 * "Everyone" audience (every verified member). Legacy FAMILY rows that still
 * have visibility entries are a selected-member thread, not Everyone.
 */
export function postAudienceLabel(
  scope: DashboardPostScope | string | null | undefined,
  visibilityCount = 0,
): string {
  if ((scope ?? "FAMILY") === "FAMILY" && visibilityCount > 0) return "Selected members";
  return postScopeShareLabel(scope ?? "FAMILY");
}
