import type { StateCreator } from "zustand";

import type { ChatMessage } from "../../../types/chat.js";
import type {
  ChatMessageSlice,
  ChatSocketSession,
  ChatState,
  ChatStoreDeps,
} from "../types.js";

import {
  applyConversationLastMessage,
  getErrorMessage,
  mergeServerMessages,
  updateMessageStatusByClientId,
  withConversationPagination,
} from "../chat-reducers.ts";

const MESSAGES_PAGE_SIZE = 50;
const OFFLINE_CHAT_ERROR = "Chat connection offline";

export function createMessageSlice(
  deps: Pick<ChatStoreDeps, "chatService" | "createId" | "getUserAuth">,
  socket: ChatSocketSession,
): StateCreator<ChatState, [], [], ChatMessageSlice> {
  return (set, get) => ({
    messagesByConversationId: {},
    paginationByConversationId: {},

    loadMessages: async (conversationId, loadOlder = false) => {
      const currentPag = get().paginationByConversationId[conversationId];
      if (currentPag?.isLoading) return;

      const nextCursor = currentPag?.nextCursor ?? undefined;
      if (loadOlder && (!currentPag?.hasMore || !nextCursor)) return;

      const cursor = loadOlder ? nextCursor : undefined;

      set((state) => ({
        paginationByConversationId: withConversationPagination(
          state.paginationByConversationId,
          conversationId,
          { isLoading: true },
        ),
      }));

      try {
        const res = await deps.chatService.getMessages(
          conversationId,
          cursor,
          MESSAGES_PAGE_SIZE,
        );
        set((state) => {
          const existing = state.messagesByConversationId[conversationId] ?? [];
          return {
            messagesByConversationId: {
              ...state.messagesByConversationId,
              [conversationId]: mergeServerMessages(
                existing,
                res.messages,
                loadOlder,
              ),
            },
            paginationByConversationId: withConversationPagination(
              state.paginationByConversationId,
              conversationId,
              {
                nextCursor: res.nextCursor,
                hasMore: res.hasMore,
                isLoading: false,
              },
            ),
          };
        });
      } catch (err) {
        set((state) => ({
          error: getErrorMessage(err, "Failed to load messages"),
          paginationByConversationId: withConversationPagination(
            state.paginationByConversationId,
            conversationId,
            { isLoading: false },
          ),
        }));
      }
    },

    sendMessage: (conversationId, rawBody) => {
      const body = rawBody.trim();
      if (!body) return;

      const { email, userId } = deps.getUserAuth();
      if (!userId) return;

      const clientMessageId = deps.createId();
      const nowIso = new Date().toISOString();
      const sentOverWs = socket.sendMessage(
        conversationId,
        clientMessageId,
        body,
      );
      const optimisticMessage: ChatMessage = {
        id: clientMessageId,
        conversationId,
        senderId: userId,
        ...(email ? { senderEmail: email } : {}),
        clientMessageId,
        body,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: sentOverWs ? "sending" : "failed",
      };

      set((state) => {
        const existing = state.messagesByConversationId[conversationId] ?? [];
        return {
          messagesByConversationId: {
            ...state.messagesByConversationId,
            [conversationId]: [...existing, optimisticMessage],
          },
          conversations: applyConversationLastMessage(
            state.conversations,
            optimisticMessage,
          ),
          ...(sentOverWs ? {} : { error: OFFLINE_CHAT_ERROR }),
        };
      });
    },

    retryMessage: (conversationId, clientMessageId) => {
      const msgs = get().messagesByConversationId[conversationId] ?? [];
      const target = msgs.find((m) => m.clientMessageId === clientMessageId);
      if (target?.status !== "failed") return;

      const sentOverWs = socket.sendMessage(
        conversationId,
        clientMessageId,
        target.body,
      );

      if (!sentOverWs) {
        set({ error: OFFLINE_CHAT_ERROR });
        return;
      }

      set((state) => ({
        error: null,
        messagesByConversationId: {
          ...state.messagesByConversationId,
          [conversationId]: updateMessageStatusByClientId(
            state.messagesByConversationId[conversationId] ?? [],
            clientMessageId,
            "sending",
          ),
        },
      }));
    },
  });
}
