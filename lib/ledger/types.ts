/**
 * Human Ledger Types
 * 
 * Public-facing types for the Human Ledger verification display.
 * These types never include private data (emails, challenge artifacts, etc.)
 */

export type LedgerVisibility = "public" | "anonymous";

export interface LedgerMember {
  /** Public handle (username slug) - null if anonymous */
  handle: string | null;
  /** Display name - null if anonymous */
  displayName: string | null;
  /** Photo URL - null if anonymous or no photo */
  photoUrl: string | null;
  /** Whether this member has opted into public listing */
  visibility: LedgerVisibility;
  /** Number of trust units this member has */
  trustUnitCount: number;
  /** Whether the member has reached Doxed status */
  isDoxed: boolean;
  /** Date the member was verified (joined the network) */
  verifiedAt: string;
  /** Whether this is the network founder (genesis node) */
  isFounder?: boolean;
}

export interface LedgerTrustUnit {
  id: string;
  members: Array<{
    handle: string | null;
    displayName: string | null;
    photoUrl: string | null;
    visibility: LedgerVisibility;
  }>;
}

export interface LedgerInvitee {
  handle: string | null;
  displayName: string | null;
  photoUrl: string | null;
  visibility: LedgerVisibility;
  trustUnitCount: number;
  isDoxed: boolean;
  verifiedAt: string;
}

export interface LedgerLineageNode {
  handle: string | null;
  displayName: string | null;
  photoUrl: string | null;
  visibility: LedgerVisibility;
  isDoxed: boolean;
  /** Distance from the queried member (1 = direct inviter, 2 = inviter's inviter, etc.) */
  depth: number;
  /** Whether this is the network founder (genesis node) */
  isFounder?: boolean;
}

export interface LedgerProfile {
  /** The member being viewed */
  member: LedgerMember;
  /** Invite lineage going up to the root (inviter, inviter's inviter, etc.) */
  lineage: LedgerLineageNode[];
  /** Trust units this member is part of */
  trustUnits: LedgerTrustUnit[];
  /** People this member invited (one layer down) */
  invitees: LedgerInvitee[];
  /** Total network size (all verified members) */
  networkSize: number;
}

export interface LedgerSearchResult {
  handle: string;
  displayName: string | null;
  photoUrl: string | null;
  isDoxed: boolean;
  trustUnitCount: number;
}
