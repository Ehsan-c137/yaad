import type { ChatConversation } from "@yaad/core/types/chat";

import { useChatStore } from "@yaad/core/store/use-chat-store";
import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { GroupMembersDialog } from "../group-members-dialog";
import { Footer } from "./footer";
import { Header } from "./header";
import { MessageThread } from "./message-thread";

export interface MessageThreadPaneProps {
  currentUserId: string | null;
  conversation: ChatConversation | undefined;
  onBack: () => void;
  onSendMessage?: (conversationId: string, body: string) => void;
  isMockConversation?: boolean;
}

export function MessageThreadPane({
  conversation,
  currentUserId,
  onBack,
  onSendMessage,
  isMockConversation = false,
}: MessageThreadPaneProps) {
  const error = useChatStore((s) => s.error);
  const clearError = useChatStore((s) => s.clearError);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [prevConvId, setPrevConvId] = useState<string | undefined>(
    conversation?.id,
  );

  if (conversation?.id !== prevConvId) {
    setPrevConvId(conversation?.id);
    setIsSearchOpen(false);
    setSearchQuery("");
    setIsMembersOpen(false);
  }

  return (
    <section
      className={cn(
        "chat-wallpaper relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
        !conversation ? "hidden md:flex" : "flex",
      )}
    >
      {!conversation ? (
        <div className="flex h-full flex-col items-center justify-center p-6 text-center text-muted-foreground">
          <div className="rounded-2xl border border-border/50 bg-background/75 px-6 py-5 backdrop-blur-xl dark:border-white/10 dark:bg-[#1a1c22]/80">
            <MessageSquarePlus className="mx-auto mb-3 size-8 opacity-50" />
            <p className="text-sm font-medium text-foreground">
              Select a conversation
            </p>
            <p className="mt-1 text-xs">
              Choose an existing thread or start a new chat.
            </p>
          </div>
        </div>
      ) : (
        <>
          <Header
            onBack={onBack}
            conversation={conversation}
            currentUserId={currentUserId!}
            isSearchOpen={isSearchOpen}
            searchQuery={searchQuery}
            onToggleSearch={() => {
              setIsSearchOpen((prev) => {
                if (prev) setSearchQuery("");
                return !prev;
              });
            }}
            onSearchQueryChange={setSearchQuery}
            onOpenMembers={
              conversation.type !== "direct"
                ? () => setIsMembersOpen(true)
                : undefined
            }
          />

          {error ? (
            <div
              role="alert"
              className="z-10 mx-3 mt-14 flex items-center justify-between rounded-full border border-destructive/30 bg-destructive/15 px-4 py-1.5 text-xs text-destructive backdrop-blur-md"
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

          <MessageThread
            conversation={conversation}
            searchQuery={searchQuery}
          />

          <Footer
            conversationId={conversation.id}
            activeConversation={!!conversation.id}
            onSendMessage={onSendMessage}
          />

          {conversation.type !== "direct" ? (
            <GroupMembersDialog
              open={isMembersOpen}
              onOpenChange={setIsMembersOpen}
              conversation={conversation}
              currentUserId={currentUserId}
              isMockConversation={isMockConversation}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
