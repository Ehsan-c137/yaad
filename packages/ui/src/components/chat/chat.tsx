import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useEffect } from "react";

import { ChatPage } from "./chat-page";
import { ChatUnauthenticated } from "./chat-unauthenticated";

export function Chat() {
  const token = useUserStore((s) => s.token);
  const connect = useChatStore((s) => s.connect);
  const reset = useChatStore((s) => s.reset);
  const loadConversations = useChatStore((s) => s.loadConversations);

  useEffect(() => {
    if (!token) {
      reset();
      return;
    }

    connect(token);
    void loadConversations();
  }, [token, connect, loadConversations, reset]);

  if (!token) {
    return <ChatUnauthenticated />;
  }

  return <ChatPage />;
}
