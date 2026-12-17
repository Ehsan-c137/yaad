import type { StateCreator } from "zustand";

import type { ChatConversation } from "../../../types/chat.ts";
import type {
  ChatConversationSlice,
  ChatSocketSession,
  ChatState,
  ChatStoreDeps,
} from "../types.ts";

import {
  applyConversationRemovedState,
  findLatestSentMessage,
  getErrorMessage,
  sortConversations,
  upsertConversation,
} from "../chat-reducers.ts";

export function createConversationSlice(
  deps: Pick<ChatStoreDeps, "chatService" | "getUserAuth">,
  socket: ChatSocketSession,
): StateCreator<ChatState, [], [], ChatConversationSlice> {
  return (set, get) => {
    const openFetchedConversation = async (
      fetchConversation: () => Promise<ChatConversation>,
    ): Promise<ChatConversation> => {
      const conv = await fetchConversation();
      set((state) => ({
        conversations: upsertConversation(state.conversations, conv),
      }));
      await get().selectConversation(conv.id);
      return conv;
    };

    return {
      conversations: [],
      activeConversationId: null,
      isLoadingConversations: false,

      loadConversations: async () => {
        set({ isLoadingConversations: true, error: null });

        try {
          const conversations = await deps.chatService.listConversations();
          set({
            conversations: sortConversations(conversations),
            isLoadingConversations: false,
          });
        } catch (err) {
          set({
            isLoadingConversations: false,
            error: getErrorMessage(err, "Failed to load conversations"),
          });
        }
      },

      selectConversation: async (conversationId) => {
        set({ activeConversationId: conversationId });
        if (!conversationId) return;

        if (!get().messagesByConversationId[conversationId]) {
          await get().loadMessages(conversationId, false);
        }

        if (get().activeConversationId !== conversationId) return;

        const msgs = get().messagesByConversationId[conversationId] ?? [];
        const latestSent = findLatestSentMessage(msgs);
        const conv = get().conversations.find((c) => c.id === conversationId);

        if (latestSent && conv && conv.unreadCount > 0) {
          await get().markConversationRead(conversationId, latestSent.id);
        }
      },

      startDirectConversation: (targetUserId) =>
        openFetchedConversation(() =>
          deps.chatService.getOrCreateDirectConversation({ targetUserId }),
        ),

      createConversation: (payload) =>
        openFetchedConversation(() =>
          deps.chatService.createConversation(payload),
        ),

      markConversationRead: async (conversationId, lastReadMessageId) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c,
          ),
        }));

        const sentOverWs = socket.sendMarkRead(
          conversationId,
          lastReadMessageId,
        );

        if (!sentOverWs) {
          await deps.chatService.markRead(conversationId, {
            lastReadMessageId,
          });
        }
      },

      addConversationMember: async (conversationId, userId, role) => {
        const updated = await deps.chatService.addConversationMember(
          conversationId,
          { userId, ...(role ? { role } : {}) },
        );
        set((state) => ({
          conversations: upsertConversation(state.conversations, updated),
        }));
        return updated;
      },

      removeConversationMember: async (conversationId, memberUserId) => {
        const result = await deps.chatService.removeConversationMember(
          conversationId,
          memberUserId,
        );
        const currentUserId = deps.getUserAuth().userId;

        if (memberUserId === currentUserId || !result.conversation) {
          set((state) => applyConversationRemovedState(state, conversationId));
          return;
        }

        const updated = result.conversation;
        set((state) => ({
          conversations: upsertConversation(state.conversations, updated),
        }));
      },

      updateConversationMemberRole: async (
        conversationId,
        memberUserId,
        role,
      ) => {
        const updated = await deps.chatService.updateConversationMemberRole(
          conversationId,
          memberUserId,
          { role },
        );
        set((state) => ({
          conversations: upsertConversation(state.conversations, updated),
        }));
        return updated;
      },
    };
  };
}
