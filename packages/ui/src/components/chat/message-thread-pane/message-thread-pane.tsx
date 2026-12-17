import type { ChatConversation } from "@yaad/core/types/chat";

import { useChatStore } from "@yaad/core/store/use-chat-store";
import { MessageSquarePlus } from "lucide-react";

import { cn } from "@/lib/utils";

import { Footer } from "./footer";
import { Header } from "./header";
import { MessageThread } from "./message-thread";

export interface MessageThreadPaneProps {
  currentUserId: string | null;
  conversation: ChatConversation | undefined;
  onBack: () => void;
  onSendMessage?: (conversationId: string, body: string) => void;
}

export function MessageThreadPane({
  conversation,
  currentUserId,
  onBack,
  onSendMessage,
}: MessageThreadPaneProps) {
  const error = useChatStore((s) => s.error);
  const clearError = useChatStore((s) => s.clearError);
  return (
    <section
      className={cn(
        "flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
        !conversation ? "hidden md:flex" : "flex",
      )}
    >
      {!conversation ? (
        <div className="flex h-full flex-col items-center justify-center p-6 text-center text-muted-foreground">
          <MessageSquarePlus className="mb-3 size-8 opacity-40" />
          <p className="text-sm font-medium text-foreground">
            Select a conversation
          </p>
          <p className="mt-1 text-xs">
            Choose an existing thread or start a new chat.
          </p>
        </div>
      ) : (
        <>
          <Header
            onBack={onBack}
            conversation={conversation}
            currentUserId={currentUserId!}
          />

          {error ? (
            <div
              role="alert"
              className="flex items-center justify-between border-b border-destructive/20 bg-destructive/10 px-4 py-1.5 text-xs text-destructive"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                className="underline hover:opacity-80"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          <MessageThread conversation={conversation} />

          <Footer
            conversationId={conversation.id}
            activeConversation={!!conversation.id}
            onSendMessage={onSendMessage}
          />
        </>
      )}
    </section>
  );
}
