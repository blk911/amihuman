/**
 * Canonical family-invite email envelope and body copy.
 * `sendInviteEmail` and the /invite preview both read this so the UI
 * cannot drift from the Resend message recipients actually get.
 */

export const INVITE_EMAIL_SUBJECT = "the trust project";

/** Used when EMAIL_FROM is unset. */
export const DEFAULT_INVITE_EMAIL_FROM = "AMIHUMAN.NET <noreply@amihuman.net>";

export function resolveInviteEmailFrom(configured?: string | null): string {
  const value = configured?.trim();
  return value ? value : DEFAULT_INVITE_EMAIL_FROM;
}

export const INVITE_EMAIL_COPY = {
  brandMark: "🌳 AMIHUMAN.NET",
  headline: "You've been invited to the family tree",
  intro: "Someone who knows you personally sent this invite.",
  prompt: "Do you know who it is?",
  photoCaption: "Who sent you this invite?",
  cta: "I know who this is →",
  privacyLead: "Private & invite-only.",
  privacyRest:
    "This link only works for you and expires in 7 days. You'll need to correctly identify the sender to join.",
  ignore: "If you don't recognise this person, you can safely ignore this email.",
  footer: "AMIHUMAN.NET · Invite-only family network",
} as const;

export type InviteEmailPreview = {
  from: string;
  subject: string;
  brandMark: string;
  headline: string;
  intro: string;
  prompt: string;
  photoCaption: string;
  cta: string;
  privacyLead: string;
  privacyRest: string;
  ignore: string;
  footer: string;
};

export function inviteEmailPreview(configuredFrom?: string | null): InviteEmailPreview {
  return {
    from: resolveInviteEmailFrom(configuredFrom),
    subject: INVITE_EMAIL_SUBJECT,
    ...INVITE_EMAIL_COPY,
  };
}
