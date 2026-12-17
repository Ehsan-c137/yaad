import type {
  ChatContact,
  ChatConversation,
  ChatParticipant,
  ChatParticipantRole,
} from "@yaad/core/types/chat";

const ROLE_ORDER: Record<ChatParticipantRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

export const ROLE_LABEL: Record<ChatParticipantRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const ROLE_BADGE_CLASS: Record<ChatParticipantRole, string> = {
  owner:
    "border-amber-500/30 bg-amber-500/10 font-medium text-amber-600 dark:text-amber-400",
  admin: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
  member: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
};

export const MOCK_CONTACTS: ChatContact[] = [
  {
    userId: "user_mock_sara",
    email: "sara@yaad.app",
    displayName: "sara",
    isCollaborator: true,
    workspaceNames: ["Personal"],
  },
  {
    userId: "user_mock_alex",
    email: "alex@yaad.app",
    displayName: "alex",
    isCollaborator: true,
    workspaceNames: ["Personal"],
  },
  {
    userId: "user_mock_maya",
    email: "maya@yaad.app",
    displayName: "maya",
    isCollaborator: true,
    workspaceNames: ["Product"],
  },
  {
    userId: "user_mock_liam",
    email: "liam@yaad.app",
    displayName: "liam",
    isCollaborator: false,
    workspaceNames: [],
  },
];

export function sortParticipants(
  participants: ChatParticipant[],
): ChatParticipant[] {
  return [...participants].sort((a, b) => {
    const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
    if (roleDiff !== 0) return roleDiff;
    return a.email.localeCompare(b.email);
  });
}

export function countOwners(participants: ChatParticipant[]): number {
  return participants.filter((p) => p.role === "owner").length;
}

export function canManageMembers(role: ChatParticipantRole): boolean {
  return role === "owner" || role === "admin";
}

export function canKickParticipant(
  currentRole: ChatParticipantRole,
  currentUserId: string | null,
  target: ChatParticipant,
): boolean {
  if (target.userId === currentUserId) return false;
  if (currentRole === "owner") return target.role !== "owner";
  if (currentRole === "admin") return target.role === "member";
  return false;
}

export function isSoleOwnerWithOthers(
  currentRole: ChatParticipantRole,
  participants: ChatParticipant[],
): boolean {
  return (
    currentRole === "owner" &&
    countOwners(participants) <= 1 &&
    participants.length > 1
  );
}

export function getChannelLabel(type: ChatConversation["type"]): string {
  return type === "workspace" ? "Workspace Channel" : "Group";
}

export function filterMockContacts(
  query: string,
  participantIds: Set<string>,
): ChatContact[] {
  const lower = query.toLowerCase();
  return MOCK_CONTACTS.filter(
    (contact) =>
      !participantIds.has(contact.userId) &&
      (contact.email.toLowerCase().includes(lower) ||
        contact.displayName.toLowerCase().includes(lower)),
  );
}
