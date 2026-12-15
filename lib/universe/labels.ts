export type InviteLabel = "Family" | "Trusted Friend" | "Work/Assoc";

/** Map stored invite relationship / intent strings onto the three public labels. */
export function inviteLabelFrom(relationship?: string | null, intent?: string | null): InviteLabel {
  const blob = `${relationship ?? ""} ${intent ?? ""}`.toLowerCase();
  if (/work|business|assoc|colleague|workspace/.test(blob)) return "Work/Assoc";
  if (/family|parent|child|sibling|spouse|youth|son|daughter|guardian/.test(blob)) return "Family";
  return "Trusted Friend";
}

export function inviteLetter(label: InviteLabel): "F" | "T" | "W" {
  if (label === "Family") return "F";
  if (label === "Work/Assoc") return "W";
  return "T";
}
