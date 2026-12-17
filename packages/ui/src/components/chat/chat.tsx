import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useCallback, useEffect, useState } from "react";

import { ChatPage } from "./chat-page";
import { ChatUnauthenticated } from "./chat-unauthenticated";
import {
  createMockChatData,
  isDevPreviewEnvironment,
  MOCK_CONVERSATION_ID,
  MOCK_USER_ID,
} from "./mock-chat-data";

function seedMockChatIntoStore(userId: string) {
  if (typeof useChatStore.setState !== "function") return;

  const { conversations, messagesByConversationId } =
    createMockChatData(userId);

  useChatStore.setState((state) => ({
    conversations,
    activeConversationId: MOCK_CONVERSATION_ID,
    error: null,
    messagesByConversationId: {
      ...state.messagesByConversationId,
      ...messagesByConversationId,
    },
  }));
}

export function Chat() {
  const token = useUserStore((s) => s.token);
  const userId = useUserStore((s) => s.userId);
  const connect = useChatStore((s) => s.connect);
  const reset = useChatStore((s) => s.reset);
  const loadConversations = useChatStore((s) => s.loadConversations);

  const isDevEnv = isDevPreviewEnvironment();
  const [isMockPreview, setIsMockPreview] = useState(() => isDevEnv);

  const startMockPreview = useCallback(() => {
    seedMockChatIntoStore(userId ?? MOCK_USER_ID);
    setIsMockPreview(true);
  }, [userId]);

  useEffect(() => {
    if (!token) {
      if (isMockPreview && isDevEnv) {
        seedMockChatIntoStore(MOCK_USER_ID);
        return;
      }

      reset();
      return;
    }

    connect(token);
    const abortController = new AbortController();

    void (async () => {
      await loadConversations();

      if (
        !abortController.signal.aborted &&
        isDevEnv &&
        useChatStore.getState().conversations.length === 0
      ) {
        seedMockChatIntoStore(useUserStore.getState().userId ?? MOCK_USER_ID);
      }
    })();

    return () => {
      abortController.abort();
    };
  }, [token, isDevEnv, isMockPreview, connect, loadConversations, reset]);

  if (!token && !isMockPreview) {
    return (
      <ChatUnauthenticated
        onPreviewMock={isDevEnv ? startMockPreview : undefined}
      />
    );
  }

  return <ChatPage isMockPreview={isMockPreview} />;
}
