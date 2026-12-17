import type { StateCreator } from "zustand";

import type {
  ChatConnectionSlice,
  ChatSocketSession,
  ChatState,
  ChatStoreDeps,
} from "../types.ts";

import {
  applyAckMessageState,
  applyConversationRemovedState,
  applyIncomingMessageState,
  applyReadUpdate,
  createInitialChatData,
  markMessagesFailedByClientId,
  upsertConversation,
} from "../chat-reducers.ts";

export function createConnectionSlice(
  deps: Pick<ChatStoreDeps, "getUserAuth">,
  socket: ChatSocketSession,
): StateCreator<ChatState, [], [], ChatConnectionSlice> {
  return (set, get) => ({
    connectionStatus: "disconnected",
    error: null,

    clearError: () => set({ error: null }),

    connect: (explicitToken) => {
      const token = explicitToken ?? deps.getUserAuth().token;
      if (!token) return;

      socket.connect(token, {
        onEvent: (event) => get().handleWsEvent(event),
        onStatusChange: (connectionStatus) => set({ connectionStatus }),
        onReconnected: () => {
          void get().loadConversations();
          const activeId = get().activeConversationId;

          if (activeId) {
            void get().loadMessages(activeId, false);
          }
        },
      });
    },

    disconnect: () => {
      socket.disconnect();
      set({ connectionStatus: "disconnected" });
    },

    reset: () => {
      get().disconnect();
      set(createInitialChatData());
    },

    handleWsEvent: (event) => {
      const currentUserId = deps.getUserAuth().userId;

      switch (event.event) {
        case "message:ack": {
          set((state) => applyAckMessageState(state, event.data.message));
          break;
        }

        case "message:new": {
          const { message } = event.data;
          const convExists = get().conversations.some(
            (c) => c.id === message.conversationId,
          );
          const isActive =
            get().activeConversationId === message.conversationId;
          const isFromOther =
            Boolean(currentUserId) && message.senderId !== currentUserId;

          set((state) =>
            applyIncomingMessageState(state, message, currentUserId),
          );

          if (isActive && isFromOther) {
            void get()
              .markConversationRead(message.conversationId, message.id)
              .catch(() => undefined);
          }

          if (!convExists) {
            void get().loadConversations();
          }

          break;
        }

        case "conversation:upsert": {
          set((state) => ({
            conversations: upsertConversation(
              state.conversations,
              event.data.conversation,
            ),
          }));
          break;
        }

        case "conversation:removed": {
          set((state) =>
            applyConversationRemovedState(state, event.data.conversationId),
          );
          break;
        }

        case "read:updated": {
          set((state) => ({
            conversations: applyReadUpdate(
              state.conversations,
              event.data,
              currentUserId,
            ),
          }));
          break;
        }

        case "error": {
          const { message, clientMessageId } = event.data;
          set((state) =>
            clientMessageId
              ? {
                  error: message,
                  messagesByConversationId: markMessagesFailedByClientId(
                    state.messagesByConversationId,
                    clientMessageId,
                  ),
                }
              : { error: message },
          );
          break;
        }

        case "auth:ok":

        case "pong":
          break;
      }
    },
  });
}
