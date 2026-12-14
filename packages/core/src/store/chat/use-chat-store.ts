import { create } from "zustand";

import type {
  ChatState,
  ChatStoreDeps,
  ConversationPaginationState,
} from "./types.js";

import { getDefaultChatWsUrl } from "../../constants/endpoints.js";
import { createChatWsClient } from "../../lib/chat/chat-ws-client.js";
import { chatService } from "../../services/chat-service.js";
import { useUserStore } from "../use-user-store.js";
import { createChatSocketSession } from "./chat-socket-session.js";
import { createConnectionSlice } from "./slices/connection-slice.js";
import { createConversationSlice } from "./slices/conversation-slice.js";
import { createMessageSlice } from "./slices/message-slice.js";

export type { ChatState, ChatStoreDeps, ConversationPaginationState };

const defaultChatStoreDeps: ChatStoreDeps = {
  chatService,
  createWsClient: createChatWsClient,
  getWsUrl: getDefaultChatWsUrl,
  getUserAuth: () => {
    const { token, userId, email } = useUserStore.getState();
    return { token, userId, email };
  },
  createId: () => crypto.randomUUID(),
};

export function createChatStore(deps: Partial<ChatStoreDeps> = {}) {
  const resolvedDeps: ChatStoreDeps = {
    ...defaultChatStoreDeps,
    ...deps,
  };
  const socket = createChatSocketSession(resolvedDeps);

  return create<ChatState>()((...args) => ({
    ...createConnectionSlice(resolvedDeps, socket)(...args),
    ...createConversationSlice(resolvedDeps, socket)(...args),
    ...createMessageSlice(resolvedDeps, socket)(...args),
  }));
}

export const useChatStore = createChatStore();
