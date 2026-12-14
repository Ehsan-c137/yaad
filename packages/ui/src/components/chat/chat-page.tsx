import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useMemo, useState } from "react";

import { ConversationListPane } from "./conversation-list-pane";
import { MessageThreadPane } from "./message-thread-pane/message-thread-pane";
import { NewChatDialog } from "./new-chat-dialog";

export function ChatPage() {
  const currentUserId = useUserStore((s) => s.userId);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const selectConversation = useChatStore((s) => s.selectConversation);

  const [isNewChatOpen, setIsNewChatOpen] = useState(false);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId),
    [conversations, activeConversationId],
  );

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
      />

      <NewChatDialog open={isNewChatOpen} onOpenChange={setIsNewChatOpen} />
    </div>
  );
}
