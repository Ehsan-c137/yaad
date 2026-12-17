import type { ChatConversation } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { Loader2, MessageSquarePlus } from "lucide-react";
import { useMemo, useState } from "react";

import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

import {
  getConversationDisplayTitle,
  getConversationSubtitle,
} from "./chat-helpers";
import { ConversationList } from "./conversation-list";
import { SearchInput } from "./search-input";

export interface ConversationListPaneProps {
  conversations: ChatConversation[];
  currentUserId: string | null;
  onSelectConversation: (conversationId: string) => void;
  onOpenNewChat: () => void;
}

export function ConversationListPane({
  conversations,
  currentUserId,
  onSelectConversation,
  onOpenNewChat,
}: ConversationListPaneProps) {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const isLoading = useChatStore((s) => s.isLoadingConversations);
  const [filterText, setFilterText] = useState("");
  const filterValue = useDebounce(filterText, 150);

  const filteredConversations = useMemo(() => {
    const q = filterValue.trim().toLowerCase();
    if (!q) return conversations;

    return conversations.filter((conv) => {
      const title = getConversationDisplayTitle(
        conv,
        currentUserId,
      ).toLowerCase();
      const subtitle = getConversationSubtitle(
        conv,
        currentUserId,
      ).toLowerCase();
      return title.includes(q) || subtitle.includes(q);
    });
  }, [conversations, filterValue, currentUserId]);

  return (
    <aside
      className={cn(
        "relative flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-r border-border/50 bg-background md:w-80 dark:border-white/8 dark:bg-[#111318]",
        activeConversationId ? "hidden md:flex" : "flex",
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 px-3 pt-2.5">
        <ListPaneHeader onOpenNewChat={onOpenNewChat} />

        <div className="pointer-events-auto">
          <SearchInput filterText={filterText} onFilterChange={setFilterText} />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-26 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
        {isLoading && conversations.length === 0 ? (
          <LoadingConversations />
        ) : filteredConversations.length === 0 ? (
          <NoConversations />
        ) : (
          <div className="space-y-1">
            <ConversationList
              conversations={filteredConversations}
              onSelectConversation={onSelectConversation}
              currentUserId={currentUserId}
              activeConversationId={activeConversationId}
            />
          </div>
        )}
      </div>
    </aside>
  );
}

function NoConversations() {
  return (
    <div className="mx-2 my-6 rounded-2xl border border-border/40 bg-muted/30 px-4 py-8 text-center dark:border-white/8 dark:bg-white/4">
      <p className="text-sm font-medium text-foreground/80">
        No conversations yet
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Start a direct message or create a channel.
      </p>
    </div>
  );
}

function LoadingConversations() {
  return (
    <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
      <Loader2 className="mr-2 size-4 animate-spin" />
      Loading conversations...
    </div>
  );
}

function ListPaneHeader({ onOpenNewChat }: { onOpenNewChat: () => void }) {
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-border/50 bg-background/75 py-1.5 pr-3.5 pl-3 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/80">
        <h1 className="text-sm font-semibold tracking-tight">Messages</h1>
        <span
          role="status"
          aria-label={`Connection: ${connectionStatus}`}
          title={`Connection: ${connectionStatus}`}
          className={cn(
            "inline-block size-2 rounded-full",
            connectionStatus === "connected" && "bg-emerald-500",
            connectionStatus === "connecting" && "bg-amber-500",
            connectionStatus === "disconnected" && "bg-muted-foreground/40",
          )}
        />
      </div>

      <div className="pointer-events-auto flex items-center rounded-full border border-border/50 bg-background/75 p-1 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/80">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onOpenNewChat}
          className="h-7 rounded-full px-2.5 text-xs font-medium hover:bg-foreground/10 dark:hover:bg-white/10"
        >
          <MessageSquarePlus className="mr-1.5 size-3.5 text-[#2b7de9] dark:text-[#5b9bff]" />
          New
        </Button>
      </div>
    </div>
  );
}
