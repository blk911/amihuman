import { distinctTrustUnitCount, isVerifiedHuman } from "../../lib/universe/guarantee";
import { inviteLabelFrom, inviteLetter } from "../../lib/universe/labels";

const sameGroup = ["a", "b", "c"];
const reshuffled = distinctTrustUnitCount([
  sameGroup,
  ["c", "b", "a"],
  ["a", "b", "c", "a"],
]);
if (reshuffled !== 1) throw new Error(`reshuffle counted ${reshuffled}`);

const distinct = distinctTrustUnitCount([
  ["a", "b"],
  ["b", "c"],
  ["d"],
]);
if (distinct !== 3) throw new Error(`distinct counted ${distinct}`);
if (!isVerifiedHuman(10) || isVerifiedHuman(9)) throw new Error("badge threshold");
if (inviteLabelFrom("spouse", null) !== "Family") throw new Error("family map");
if (inviteLabelFrom("frnd", null) !== "Trusted Friend") throw new Error("friend map");
if (inviteLabelFrom(null, "business_member") !== "Work/Assoc") throw new Error("work map");
if (inviteLetter("Family") !== "F" || inviteLetter("Work/Assoc") !== "W") throw new Error("letters");
console.log("universe checks ok");
