import type { ChatMessage } from "@yaad/core/types/chat";

import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useCallback, useMemo, useState } from "react";

import { ConversationListPane } from "./conversation-list-pane";
import { MessageThreadPane } from "./message-thread-pane/message-thread-pane";
import { MOCK_USER_ID } from "./mock-chat-data";
import { NewChatDialog } from "./new-chat-dialog";

export function ChatPage({
  isMockPreview = false,
}: {
  isMockPreview?: boolean;
} = {}) {
  const userId = useUserStore((s) => s.userId);
  const currentUserId = userId ?? (isMockPreview ? MOCK_USER_ID : null);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const selectConversation = useChatStore((s) => s.selectConversation);

  const [isNewChatOpen, setIsNewChatOpen] = useState(false);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId),
    [conversations, activeConversationId],
  );

  const handleSendMockMessage = useCallback(
    (conversationId: string, body: string) => {
      const senderId = currentUserId ?? MOCK_USER_ID;
      const nowIso = new Date().toISOString();
      const id = `msg_mock_${Date.now()}`;
      const newMessage: ChatMessage = {
        id,
        conversationId,
        senderId,
        senderEmail: "you@yaad.app",
        clientMessageId: `client_${id}`,
        body,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: "sent",
      };

      useChatStore.setState((state) => {
        const existing = state.messagesByConversationId[conversationId] ?? [];
        return {
          messagesByConversationId: {
            ...state.messagesByConversationId,
            [conversationId]: [...existing, newMessage],
          },
          conversations: state.conversations.map((conv) =>
            conv.id === conversationId
              ? {
                  ...conv,
                  lastMessage: newMessage,
                  lastMessageAt: nowIso,
                  updatedAt: nowIso,
                }
              : conv,
          ),
        };
      });
    },
    [currentUserId],
  );

  const isMockConversation =
    isMockPreview || Boolean(activeConversation?.id.startsWith("conv_mock_"));

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <ConversationListPane
        conversations={conversations}
        currentUserId={currentUserId}
        onSelectConversation={(id) => void selectConversation(id)}
        onOpenNewChat={() => setIsNewChatOpen(true)}
      />

      <MessageThreadPane
        conversation={activeConversation}
        currentUserId={currentUserId}
        onBack={() => void selectConversation(null)}
        onSendMessage={isMockConversation ? handleSendMockMessage : undefined}
        isMockConversation={isMockConversation}
      />

      <NewChatDialog open={isNewChatOpen} onOpenChange={setIsNewChatOpen} />
    </div>
  );
}
