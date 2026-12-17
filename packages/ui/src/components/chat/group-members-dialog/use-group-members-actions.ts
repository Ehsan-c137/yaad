import type {
  ChatContact,
  ChatConversation,
  ChatParticipant,
  ChatParticipantRole,
} from "@yaad/core/types/chat";

import { applyConversationRemovedState } from "@yaad/core/store/chat/chat-reducers";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useState } from "react";
import { toast } from "sonner";

import { formatEmailName } from "../chat-helpers";
import { ROLE_LABEL } from "./helpers";

interface UseGroupMembersActionsOptions {
  conversationId: string;
  currentUserId: string | null;
  isOwner: boolean;
  isMockConversation: boolean;
  isSoleOwnerWithOthers: boolean;
}

export function useGroupMembersActions({
  conversationId,
  currentUserId,
  isOwner,
  isMockConversation,
  isSoleOwnerWithOthers,
}: UseGroupMembersActionsOptions) {
  const addConversationMember = useChatStore((s) => s.addConversationMember);
  const removeConversationMember = useChatStore(
    (s) => s.removeConversationMember,
  );
  const updateConversationMemberRole = useChatStore(
    (s) => s.updateConversationMemberRole,
  );

  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  const updateMockConversation = (
    updater: (conv: ChatConversation) => ChatConversation,
  ) => {
    useChatStore.setState((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversationId ? updater(c) : c,
      ),
    }));
  };

  const runMemberAction = async ({
    userId,
    operation,
    successMessage,
    fallbackError,
  }: {
    userId: string;
    operation: () => Promise<void> | void;
    successMessage: string;
    fallbackError: string;
  }): Promise<boolean> => {
    setBusyUserId(userId);

    try {
      await operation();
      toast.success(successMessage);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : fallbackError);
      return false;
    } finally {
      setBusyUserId(null);
    }
  };

  const addMember = (
    contact: ChatContact,
    selectedRole: ChatParticipantRole,
  ): Promise<boolean> => {
    const assignedRole: ChatParticipantRole = isOwner ? selectedRole : "member";

    return runMemberAction({
      userId: contact.userId,
      operation: async () => {
        if (isMockConversation) {
          const now = new Date().toISOString();
          updateMockConversation((conv) => ({
            ...conv,
            participants: [
              ...conv.participants,
              {
                userId: contact.userId,
                email: contact.email,
                role: assignedRole,
                lastReadMessageId: null,
                lastReadAt: null,
                joinedAt: now,
              },
            ],
            updatedAt: now,
          }));
        } else {
          await addConversationMember(
            conversationId,
            contact.userId,
            assignedRole,
          );
        }
      },
      successMessage: `Added ${contact.displayName} to group`,
      fallbackError: "Failed to add member",
    });
  };

  const kickMember = (target: ChatParticipant): Promise<boolean> =>
    runMemberAction({
      userId: target.userId,
      operation: async () => {
        if (isMockConversation) {
          const now = new Date().toISOString();
          updateMockConversation((conv) => ({
            ...conv,
            participants: conv.participants.filter(
              (p) => p.userId !== target.userId,
            ),
            updatedAt: now,
          }));
        } else {
          await removeConversationMember(conversationId, target.userId);
        }
      },
      successMessage: `Removed ${formatEmailName(target.email)}`,
      fallbackError: "Failed to remove member",
    });

  const changeMemberRole = async (
    target: ChatParticipant,
    nextRole: ChatParticipantRole,
  ): Promise<boolean> => {
    if (nextRole === target.role) return false;

    return runMemberAction({
      userId: target.userId,
      operation: async () => {
        if (isMockConversation) {
          const now = new Date().toISOString();
          updateMockConversation((conv) => ({
            ...conv,
            participants: conv.participants.map((p) =>
              p.userId === target.userId ? { ...p, role: nextRole } : p,
            ),
            updatedAt: now,
          }));
        } else {
          await updateConversationMemberRole(
            conversationId,
            target.userId,
            nextRole,
          );
        }
      },
      successMessage: `Updated ${formatEmailName(target.email)} to ${ROLE_LABEL[nextRole]}`,
      fallbackError: "Failed to update member role",
    });
  };

  const leaveGroup = async (onLeft: () => void) => {
    if (!currentUserId || isSoleOwnerWithOthers) return;
    setIsLeaving(true);

    try {
      if (isMockConversation) {
        useChatStore.setState((state) =>
          applyConversationRemovedState(state, conversationId),
        );
      } else {
        await removeConversationMember(conversationId, currentUserId);
      }

      onLeft();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to leave group");
    } finally {
      setIsLeaving(false);
    }
  };

  return {
    busyUserId,
    isLeaving,
    addMember,
    kickMember,
    changeMemberRole,
    leaveGroup,
  };
}
