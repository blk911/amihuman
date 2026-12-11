/**
 * Msg Vault chat list: one row per person, and header avatar identity.
 * Run: npx tsx scripts/msg-vault/verify-chat-list-dedupe.ts
 */

import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// tsx compiles these components with the classic JSX runtime. Next itself
// uses the automatic runtime, so this only matters for the markup check below.
(globalThis as unknown as { React: typeof React }).React = React;
import { ConversationListPanel } from "@/components/msg-vault/layout/ConversationListPanel";
import { ConversationPanel } from "@/components/msg-vault/ConversationPanel";
import {
  contactsWithoutExistingDirectChat,
  conversationHeaderAvatar,
} from "@/lib/msg-vault/display";
import {
  directPeerUserId,
  findDirectConversationByPeer,
  makeDirectConversationKey,
} from "@/lib/msg-vault/directKey";
import { MsgConversationKind } from "@/types/msg-vault";
import type { MsgConversationDTO, MsgParticipantDTO } from "@/types/msg-vault";

function assert(label: string, condition: boolean) {
  if (!condition) {
    console.error(`FAIL: ${label}`);
    process.exit(1);
  }
  console.log(`ok: ${label}`);
}

const me = "user-spencer";
const oleta = "user-oleta";
const other = "user-other";

function participant(
  conversationId: string,
  userId: string,
  name: { firstName: string; lastName: string; photoUrl: string | null },
): MsgParticipantDTO {
  return {
    id: `p-${conversationId}-${userId}`,
    conversationId,
    userId,
    role: "PARTICIPANT",
    status: "ACTIVE",
    joinedAt: "2026-01-01T00:00:00.000Z",
    lastReadAt: null,
    mutedAt: null,
    user: { id: userId, ...name },
  };
}

function directConv(
  id: string,
  peerId: string,
  peerName: { firstName: string; lastName: string; photoUrl: string | null },
  extra: Partial<MsgConversationDTO> = {},
): MsgConversationDTO {
  return {
    id,
    kind: MsgConversationKind.DIRECT,
    title: null,
    createdById: me,
    trustUnitId: null,
    directKey: makeDirectConversationKey(me, peerId),
    visibilityScope: "GUARDIAN_ONLY",
    status: "ACTIVE",
    lastMessageAt: "2026-05-01T12:00:00.000Z",
    createdAt: "2026-05-01T12:00:00.000Z",
    updatedAt: "2026-05-01T12:00:00.000Z",
    participants: [
      participant(id, me, { firstName: "Spencer", lastName: "Wendt", photoUrl: null }),
      participant(id, peerId, peerName),
    ],
    ...extra,
  };
}

const oletaName = { firstName: "Oleta", lastName: "Shaw", photoUrl: "/uploads/oleta.jpg" };
const activeOleta = directConv("conv-oleta", oleta, oletaName);

const legacyOleta = directConv("conv-oleta-legacy", oleta, oletaName, {
  directKey: null,
  title: "Oleta Shaw",
});

const oletaContact = {
  userId: oleta,
  firstName: "Oleta",
  lastName: "Shaw",
  photoUrl: "/uploads/oleta.jpg",
  reasons: ["Family member you invited"],
  existingConversationId: null as string | null,
};

const otherContact = {
  userId: other,
  firstName: "Ada",
  lastName: "Lovelace",
  photoUrl: null,
  reasons: ["Approved family connection"],
  existingConversationId: null as string | null,
};

const hiddenByParticipant = contactsWithoutExistingDirectChat(
  [oletaContact, otherContact],
  [legacyOleta],
  me,
);
assert(
  "legacy 1:1 without directKey hides that person's Start chat row",
  hiddenByParticipant.length === 1 && hiddenByParticipant[0]?.userId === other,
);

const hiddenByKeyOnly = contactsWithoutExistingDirectChat(
  [{ ...oletaContact, existingConversationId: null }],
  [
    {
      ...activeOleta,
      participants: undefined,
    },
  ],
  me,
);
assert(
  "directKey match hides Start chat even when participants are missing",
  hiddenByKeyOnly.length === 0,
);

const hiddenByStoredId = contactsWithoutExistingDirectChat(
  [{ ...oletaContact, existingConversationId: "conv-oleta" }],
  [{ ...activeOleta, participants: undefined, directKey: "not-the-canonical-key" }],
  me,
);
assert(
  "stored conversation id hides Start chat when that chat is in the list",
  hiddenByStoredId.length === 0,
);

const kept = contactsWithoutExistingDirectChat([oletaContact, otherContact], [], me);
assert(
  "people with no 1:1 stay as Start chat rows",
  kept.length === 2,
);

const threadOnly: MsgConversationDTO = {
  ...activeOleta,
  id: "thread-1",
  kind: MsgConversationKind.THREAD,
  directKey: null,
  title: "Family thread",
};
const stillStartable = contactsWithoutExistingDirectChat([oletaContact], [threadOnly], me);
assert(
  "a group thread does not hide that person's Start chat row",
  stillStartable.length === 1,
);

const archived = directConv("conv-archived", oleta, oletaName, { archivedForViewer: true });
const hiddenWhenArchived = contactsWithoutExistingDirectChat(
  [oletaContact],
  [archived],
  me,
);
assert(
  "an archived 1:1 still counts as an existing chat",
  hiddenWhenArchived.length === 0,
);

const dupContacts = contactsWithoutExistingDirectChat(
  [otherContact, { ...otherContact }],
  [],
  me,
);
assert("duplicate contact payloads collapse to one row", dupContacts.length === 1);

const foundLegacy = findDirectConversationByPeer([legacyOleta, activeOleta], me, oleta);
assert(
  "opening a person prefers the canonical directKey chat over a legacy duplicate",
  foundLegacy?.id === "conv-oleta",
);

const foundOnlyLegacy = findDirectConversationByPeer([legacyOleta], me, oleta);
assert(
  "opening a person falls back to the legacy 1:1 instead of starting another",
  foundOnlyLegacy?.id === "conv-oleta-legacy",
);

assert(
  "new chat records the peer so the Start chat row can be retired",
  directPeerUserId(activeOleta, me) === oleta,
);

const avatar = conversationHeaderAvatar(activeOleta, me);
assert(
  "header avatar uses the other person's photo and name",
  avatar.firstName === "Oleta" &&
    avatar.lastName === "Shaw" &&
    avatar.photoUrl === "/uploads/oleta.jpg",
);

const noPhoto = conversationHeaderAvatar(
  directConv("conv-nophoto", oleta, { ...oletaName, photoUrl: null }),
  me,
);
assert(
  "header avatar falls back to initials source when there is no photo",
  noPhoto.firstName === "Oleta" && noPhoto.lastName === "Shaw" && noPhoto.photoUrl === null,
);

const groupAvatar = conversationHeaderAvatar(
  {
    ...threadOnly,
    participants: [
      participant("thread-1", me, { firstName: "Spencer", lastName: "Wendt", photoUrl: null }),
      participant("thread-1", oleta, oletaName),
      participant("thread-1", other, {
        firstName: "Ada",
        lastName: "Lovelace",
        photoUrl: "/uploads/ada.jpg",
      }),
    ],
  },
  me,
);
assert(
  "group threads use the title for initials and do not borrow one member's photo",
  groupAvatar.firstName === "Family" &&
    groupAvatar.lastName === "thread" &&
    groupAvatar.photoUrl === null,
);

const listHtml = renderToStaticMarkup(
  createElement(ConversationListPanel, {
    filter: "chats",
    currentUserId: me,
    directConversations: [legacyOleta],
    archivedDirectConversations: [],
    threadConversations: [],
    contacts: [oletaContact, otherContact],
    notices: [],
    selectedConversationId: "conv-oleta-legacy",
    selectedNoticeId: null,
    onSelectConversation: () => {},
    onOpenContact: () => {},
    onSelectNotice: () => {},
    onStartChat: () => {},
  }),
);
const oletaRows = listHtml.split("Oleta Shaw").length - 1;
const startChatRows = listHtml.split("Start chat").length - 1;
// Name is the row label and the button title, so one person is two occurrences.
assert("rendered list shows Oleta once", oletaRows === 2);
assert("rendered list keeps Start chat only for people without a 1:1", startChatRows === 1);
assert("rendered list still offers Ada as Start chat", listHtml.includes("Ada Lovelace"));

const afterStart = directConv("conv-ada", other, {
  firstName: "Ada",
  lastName: "Lovelace",
  photoUrl: null,
}, { lastMessageAt: null });
const afterStartHtml = renderToStaticMarkup(
  createElement(ConversationListPanel, {
    filter: "chats",
    currentUserId: me,
    directConversations: [afterStart],
    contacts: [{ ...otherContact, existingConversationId: "conv-ada" }],
    notices: [],
    selectedConversationId: "conv-ada",
    selectedNoticeId: null,
    onSelectConversation: () => {},
    onOpenContact: () => {},
    onSelectNotice: () => {},
    onStartChat: () => {},
  }),
);
assert(
  "starting a chat replaces the Start chat row instead of leaving both",
  afterStartHtml.includes("Ada Lovelace") && !afterStartHtml.includes("Start chat"),
);

const headerHtml = renderToStaticMarkup(
  createElement(ConversationPanel, {
    conversation: activeOleta,
    messages: [],
    currentUserId: me,
    onMessageSent: () => {},
    onConversationUpdated: () => {},
  }),
);
assert("chat header shows the person's name", headerHtml.includes("Oleta Shaw"));
assert(
  "chat header shows the person's photo",
  headerHtml.includes('src="/uploads/oleta.jpg"'),
);

const initialsHtml = renderToStaticMarkup(
  createElement(ConversationPanel, {
    conversation: directConv("conv-nophoto", oleta, { ...oletaName, photoUrl: null }),
    messages: [],
    currentUserId: me,
    onMessageSent: () => {},
    onConversationUpdated: () => {},
  }),
);
assert("chat header falls back to initials when there is no photo", initialsHtml.includes("OS"));
assert(
  "initials header does not invent a photo",
  !initialsHtml.includes("<img"),
);

console.log("\nAll chat-list dedupe checks passed.");
