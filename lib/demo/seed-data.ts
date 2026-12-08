/**
 * Demo Network Seed Data
 * 
 * ~30 members in triads (trust units of 3 mutually vouching people),
 * spreading 3-4 layers deep from a root (blk911 / Spencer), with an invite lineage.
 * 
 * The demo network attaches UNDER the real blk911 member:
 * - blk911 is in several demo triads (targeting ~8 trust units for a rich "in progress" view)
 * - blk911 is the inviter at the top of the demo lineage
 * - All demo members are flagged with isDemo: true
 * 
 * Mix of states:
 * - Several at Doxed (>= DOXED_THRESHOLD trust units)
 * - Several in progress (e.g. 2/10, 6/10)
 * - Some opted into public naming, some anonymous on ledger
 * 
 * TRAP/test scenarios:
 * (a) Bot-like account that failed identity challenge 3 times → auto-expired
 * (b) Incomplete triad (only 2 of 3 vouched)
 * (c) Pending/expired invite
 * (d) Suspicious account vouched only by one cluster (low network diversity)
 * (e) Member who revoked a vouch
 */

import { DOXED_THRESHOLD } from "@/lib/trust/config";

/**
 * Default anchor handle. The demo network attaches under this real user.
 */
export const DEFAULT_ANCHOR_HANDLE = "blk911";

/**
 * Placeholder for the anchor user in triads. Replaced with real user ID at seed time.
 */
export const ANCHOR_PLACEHOLDER = "__ANCHOR__";

export interface DemoMember {
  handle: string;
  firstName: string;
  lastName: string;
  email: string;
  photoUrl?: string;
  isPublicInTree: boolean;
  invitedByHandle?: string;
  layer: number;
}

export interface DemoTriad {
  memberHandles: [string, string, string];
}

export interface DemoScenario {
  id: string;
  label: string;
  description: string;
  type: "failed_challenge" | "incomplete_triad" | "pending_invite" | "expired_invite" | "low_diversity" | "revoked_vouch";
  relatedHandle?: string;
  relatedEmail?: string;
}

const DEMO_PREFIX = "demo-";

export function demoHandle(name: string): string {
  return `${DEMO_PREFIX}${name.toLowerCase().replace(/\s+/g, "-")}`;
}

export function isDemoHandle(handle: string): boolean {
  return handle.startsWith(DEMO_PREFIX);
}

export const DEMO_MEMBERS: DemoMember[] = [
  // Layer 1: Anchor's (blk911) direct invitees (5 people)
  // Note: Layer 0 is the anchor user (blk911), who is NOT in this array (real user)
  { handle: demoHandle("maya-chen"), firstName: "Maya", lastName: "Chen", email: "maya.chen@demo.amihuman.net", isPublicInTree: true, invitedByHandle: ANCHOR_PLACEHOLDER, layer: 1 },
  { handle: demoHandle("james-taylor"), firstName: "James", lastName: "Taylor", email: "james.taylor@demo.amihuman.net", isPublicInTree: true, invitedByHandle: ANCHOR_PLACEHOLDER, layer: 1 },
  { handle: demoHandle("sofia-patel"), firstName: "Sofia", lastName: "Patel", email: "sofia.patel@demo.amihuman.net", isPublicInTree: true, invitedByHandle: ANCHOR_PLACEHOLDER, layer: 1 },
  { handle: demoHandle("liam-oconnor"), firstName: "Liam", lastName: "O'Connor", email: "liam.oconnor@demo.amihuman.net", isPublicInTree: false, invitedByHandle: ANCHOR_PLACEHOLDER, layer: 1 },
  { handle: demoHandle("aisha-williams"), firstName: "Aisha", lastName: "Williams", email: "aisha.williams@demo.amihuman.net", isPublicInTree: true, invitedByHandle: ANCHOR_PLACEHOLDER, layer: 1 },
  
  // Layer 2: Second generation (12 people)
  { handle: demoHandle("david-kim"), firstName: "David", lastName: "Kim", email: "david.kim@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("maya-chen"), layer: 2 },
  { handle: demoHandle("emma-rodriguez"), firstName: "Emma", lastName: "Rodriguez", email: "emma.rodriguez@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("james-taylor"), layer: 2 },
  { handle: demoHandle("noah-jackson"), firstName: "Noah", lastName: "Jackson", email: "noah.jackson@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("james-taylor"), layer: 2 },
  { handle: demoHandle("ava-martinez"), firstName: "Ava", lastName: "Martinez", email: "ava.martinez@demo.amihuman.net", isPublicInTree: false, invitedByHandle: demoHandle("james-taylor"), layer: 2 },
  
  { handle: demoHandle("ethan-brown"), firstName: "Ethan", lastName: "Brown", email: "ethan.brown@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("sofia-patel"), layer: 2 },
  { handle: demoHandle("mia-garcia"), firstName: "Mia", lastName: "Garcia", email: "mia.garcia@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("sofia-patel"), layer: 2 },
  { handle: demoHandle("alex-nguyen"), firstName: "Alex", lastName: "Nguyen", email: "alex.nguyen@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("sofia-patel"), layer: 2 },
  
  { handle: demoHandle("olivia-jones"), firstName: "Olivia", lastName: "Jones", email: "olivia.jones@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("aisha-williams"), layer: 2 },
  { handle: demoHandle("lucas-wilson"), firstName: "Lucas", lastName: "Wilson", email: "lucas.wilson@demo.amihuman.net", isPublicInTree: false, invitedByHandle: demoHandle("aisha-williams"), layer: 2 },
  
  { handle: demoHandle("isabella-lee"), firstName: "Isabella", lastName: "Lee", email: "isabella.lee@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("david-kim"), layer: 2 },
  { handle: demoHandle("jack-anderson"), firstName: "Jack", lastName: "Anderson", email: "jack.anderson@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("david-kim"), layer: 2 },
  { handle: demoHandle("zoe-thomas"), firstName: "Zoe", lastName: "Thomas", email: "zoe.thomas@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("david-kim"), layer: 2 },
  { handle: demoHandle("ryan-white"), firstName: "Ryan", lastName: "White", email: "ryan.white@demo.amihuman.net", isPublicInTree: false, invitedByHandle: demoHandle("david-kim"), layer: 2 },
  
  // Layer 3: Third generation (10 people)
  { handle: demoHandle("chloe-harris"), firstName: "Chloe", lastName: "Harris", email: "chloe.harris@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("emma-rodriguez"), layer: 3 },
  { handle: demoHandle("ben-clark"), firstName: "Ben", lastName: "Clark", email: "ben.clark@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("emma-rodriguez"), layer: 3 },
  
  { handle: demoHandle("lily-lewis"), firstName: "Lily", lastName: "Lewis", email: "lily.lewis@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("ethan-brown"), layer: 3 },
  { handle: demoHandle("max-walker"), firstName: "Max", lastName: "Walker", email: "max.walker@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("ethan-brown"), layer: 3 },
  
  { handle: demoHandle("grace-hall"), firstName: "Grace", lastName: "Hall", email: "grace.hall@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("olivia-jones"), layer: 3 },
  { handle: demoHandle("sam-allen"), firstName: "Sam", lastName: "Allen", email: "sam.allen@demo.amihuman.net", isPublicInTree: false, invitedByHandle: demoHandle("olivia-jones"), layer: 3 },
  
  { handle: demoHandle("hannah-young"), firstName: "Hannah", lastName: "Young", email: "hannah.young@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("isabella-lee"), layer: 3 },
  { handle: demoHandle("tyler-king"), firstName: "Tyler", lastName: "King", email: "tyler.king@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("isabella-lee"), layer: 3 },
  
  // Layer 4: Fourth generation (3 people - edge of network)
  { handle: demoHandle("natalie-scott"), firstName: "Natalie", lastName: "Scott", email: "natalie.scott@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("chloe-harris"), layer: 4 },
  { handle: demoHandle("kevin-green"), firstName: "Kevin", lastName: "Green", email: "kevin.green@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("lily-lewis"), layer: 4 },
  
  // Special: Low diversity member (only vouched by one cluster)
  { handle: demoHandle("isolated-ian"), firstName: "Ian", lastName: "Isolated", email: "ian.isolated@demo.amihuman.net", isPublicInTree: true, invitedByHandle: demoHandle("ryan-white"), layer: 3 },
];

export const DEMO_TRIADS: DemoTriad[] = [
  // ANCHOR (blk911) triads — targeting ~8 trust units for a rich "in progress" dashboard
  // The anchor is in triads with their direct invitees
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("maya-chen"), demoHandle("james-taylor")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("james-taylor"), demoHandle("sofia-patel")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("sofia-patel"), demoHandle("liam-oconnor")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("liam-oconnor"), demoHandle("aisha-williams")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("aisha-williams"), demoHandle("maya-chen")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("maya-chen"), demoHandle("sofia-patel")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("james-taylor"), demoHandle("aisha-williams")] },
  { memberHandles: [ANCHOR_PLACEHOLDER, demoHandle("david-kim"), demoHandle("maya-chen")] },
  
  // Maya's triads (she's in 10+ triads to be Doxed)
  { memberHandles: [demoHandle("maya-chen"), demoHandle("james-taylor"), demoHandle("sofia-patel")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("james-taylor"), demoHandle("liam-oconnor")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("sofia-patel"), demoHandle("aisha-williams")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("aisha-williams"), demoHandle("david-kim")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("david-kim"), demoHandle("james-taylor")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("liam-oconnor"), demoHandle("sofia-patel")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("emma-rodriguez"), demoHandle("james-taylor")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("ethan-brown"), demoHandle("sofia-patel")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("olivia-jones"), demoHandle("aisha-williams")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("isabella-lee"), demoHandle("david-kim")] },
  { memberHandles: [demoHandle("maya-chen"), demoHandle("jack-anderson"), demoHandle("david-kim")] },
  
  // James's triads (6 triads - in progress)
  { memberHandles: [demoHandle("james-taylor"), demoHandle("emma-rodriguez"), demoHandle("noah-jackson")] },
  { memberHandles: [demoHandle("james-taylor"), demoHandle("noah-jackson"), demoHandle("ava-martinez")] },
  { memberHandles: [demoHandle("james-taylor"), demoHandle("sofia-patel"), demoHandle("ethan-brown")] },
  { memberHandles: [demoHandle("james-taylor"), demoHandle("chloe-harris"), demoHandle("emma-rodriguez")] },
  { memberHandles: [demoHandle("james-taylor"), demoHandle("ben-clark"), demoHandle("emma-rodriguez")] },
  
  // Sofia's triads (8 triads - in progress)
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("ethan-brown"), demoHandle("mia-garcia")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("mia-garcia"), demoHandle("alex-nguyen")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("alex-nguyen"), demoHandle("ethan-brown")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("lily-lewis"), demoHandle("ethan-brown")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("max-walker"), demoHandle("ethan-brown")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("aisha-williams"), demoHandle("olivia-jones")] },
  { memberHandles: [demoHandle("sofia-patel"), demoHandle("james-taylor"), demoHandle("liam-oconnor")] },
  
  // David's triads (11 triads - Doxed)
  { memberHandles: [demoHandle("david-kim"), demoHandle("isabella-lee"), demoHandle("jack-anderson")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("jack-anderson"), demoHandle("zoe-thomas")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("zoe-thomas"), demoHandle("ryan-white")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("ryan-white"), demoHandle("isabella-lee")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("hannah-young"), demoHandle("isabella-lee")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("tyler-king"), demoHandle("isabella-lee")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("james-taylor"), demoHandle("sofia-patel")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("aisha-williams"), demoHandle("liam-oconnor")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("maya-chen"), demoHandle("james-taylor")] },
  { memberHandles: [demoHandle("david-kim"), demoHandle("emma-rodriguez"), demoHandle("james-taylor")] },
  
  // Aisha's triads (3 triads - early progress)
  { memberHandles: [demoHandle("aisha-williams"), demoHandle("olivia-jones"), demoHandle("lucas-wilson")] },
  { memberHandles: [demoHandle("aisha-williams"), demoHandle("grace-hall"), demoHandle("olivia-jones")] },
  
  // Emma's triads (4 triads)
  { memberHandles: [demoHandle("emma-rodriguez"), demoHandle("chloe-harris"), demoHandle("ben-clark")] },
  { memberHandles: [demoHandle("emma-rodriguez"), demoHandle("noah-jackson"), demoHandle("ava-martinez")] },
  
  // Isabella's triads (5 triads)
  { memberHandles: [demoHandle("isabella-lee"), demoHandle("hannah-young"), demoHandle("tyler-king")] },
  { memberHandles: [demoHandle("isabella-lee"), demoHandle("jack-anderson"), demoHandle("zoe-thomas")] },
  { memberHandles: [demoHandle("isabella-lee"), demoHandle("natalie-scott"), demoHandle("chloe-harris")] },
  
  // Deeper layer triads
  { memberHandles: [demoHandle("chloe-harris"), demoHandle("ben-clark"), demoHandle("natalie-scott")] },
  { memberHandles: [demoHandle("lily-lewis"), demoHandle("max-walker"), demoHandle("kevin-green")] },
  { memberHandles: [demoHandle("olivia-jones"), demoHandle("grace-hall"), demoHandle("sam-allen")] },
  
  // Ian's only triad (low diversity - all from Ryan's cluster)
  { memberHandles: [demoHandle("isolated-ian"), demoHandle("ryan-white"), demoHandle("zoe-thomas")] },
];

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "failed-challenge",
    label: "Failed Identity Challenge (Bot-like)",
    description: "This invite was auto-expired after 3 failed identity challenge attempts — typical bot behavior",
    type: "failed_challenge",
    relatedEmail: "bot.attempt@demo.amihuman.net",
  },
  {
    id: "incomplete-triad",
    label: "Incomplete Triad",
    description: "Liam, Ethan, and Mia were proposed as a triad but Mia hasn't approved yet — only 2 of 3 vouched",
    type: "incomplete_triad",
    relatedHandle: demoHandle("liam-oconnor"),
  },
  {
    id: "pending-invite",
    label: "Pending Invite",
    description: "Fresh invite waiting for recipient to complete identity challenge",
    type: "pending_invite",
    relatedEmail: "pending.person@demo.amihuman.net",
  },
  {
    id: "expired-invite",
    label: "Expired Invite",
    description: "Invite that expired without being accepted (7 days elapsed)",
    type: "expired_invite",
    relatedEmail: "expired.person@demo.amihuman.net",
  },
  {
    id: "low-diversity",
    label: "Low Network Diversity",
    description: "Ian is vouched only by members from Ryan's cluster — potential sybil or social-engineering vector",
    type: "low_diversity",
    relatedHandle: demoHandle("isolated-ian"),
  },
  {
    id: "revoked-vouch",
    label: "Revoked Vouch",
    description: "Lucas revoked his vouch for Sam after a trust violation — trust unit dissolved",
    type: "revoked_vouch",
    relatedHandle: demoHandle("sam-allen"),
  },
];

export function getDemoMemberTrustUnitCount(handle: string): number {
  return DEMO_TRIADS.filter(t => t.memberHandles.includes(handle)).length;
}

export function isDemoMemberDoxed(handle: string): boolean {
  return getDemoMemberTrustUnitCount(handle) >= DOXED_THRESHOLD;
}

export function getDemoMembersByDoxedStatus(): { doxed: DemoMember[]; inProgress: DemoMember[] } {
  const doxed: DemoMember[] = [];
  const inProgress: DemoMember[] = [];
  
  for (const member of DEMO_MEMBERS) {
    if (isDemoMemberDoxed(member.handle)) {
      doxed.push(member);
    } else {
      inProgress.push(member);
    }
  }
  
  return { doxed, inProgress };
}
