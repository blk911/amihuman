/**
 * Everyone (FAMILY, no recipient rows) is visible to other verified members.
 * Run: npx tsx scripts/posts/verify-everyone-feed.ts
 */

import { isVisibleOnDashboardFeed } from "@/lib/posts/dashboard-feed-where";
import { postAudienceLabel } from "@/lib/posts/scope-labels";

function assert(label: string, condition: boolean) {
  if (!condition) {
    console.error(`FAIL: ${label}`);
    process.exit(1);
  }
  console.log(`ok: ${label}`);
}

const author = "member-a";
const viewer = "member-b";

assert(
  "Everyone post from one member shows on another member's dashboard feed",
  isVisibleOnDashboardFeed(
    { authorId: author, scope: "FAMILY", visibilityUserIds: [] },
    viewer,
  ),
);

assert(
  "the author still sees their own Everyone post",
  isVisibleOnDashboardFeed(
    { authorId: author, scope: "FAMILY", visibilityUserIds: [] },
    author,
  ),
);

assert(
  "a private post is hidden from members who were not chosen",
  !isVisibleOnDashboardFeed(
    { authorId: author, scope: "PRIVATE", visibilityUserIds: ["member-c"] },
    viewer,
  ),
);

assert(
  "a private post is visible to a chosen member",
  isVisibleOnDashboardFeed(
    { authorId: author, scope: "PRIVATE", visibilityUserIds: [viewer] },
    viewer,
  ),
);

assert(
  "a legacy family post with recipients is not Everyone",
  !isVisibleOnDashboardFeed(
    { authorId: author, scope: "FAMILY", visibilityUserIds: ["member-c"] },
    viewer,
  ),
);

assert(
  "a space post is visible only to members of that space",
  isVisibleOnDashboardFeed(
    {
      authorId: author,
      scope: "BUSINESS",
      visibilityUserIds: [],
      spaceMemberIds: [viewer],
    },
    viewer,
  ) &&
    !isVisibleOnDashboardFeed(
      {
        authorId: author,
        scope: "BUSINESS",
        visibilityUserIds: [],
        spaceMemberIds: ["member-c"],
      },
      viewer,
    ),
);

assert(
  "composer audience label for a network-wide post is Everyone",
  postAudienceLabel("FAMILY", 0) === "Everyone",
);

assert(
  "legacy recipient rows are not labeled Everyone",
  postAudienceLabel("FAMILY", 2) === "Selected members",
);

console.log("\nEveryone feed checks passed.");
