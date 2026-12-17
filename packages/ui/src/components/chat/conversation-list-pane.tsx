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
        "flex h-full min-h-0 w-full shrink-0 flex-col border-r border-border/70 md:w-80",
        activeConversationId ? "hidden md:flex" : "flex",
      )}
    >
      <ListPaneHeader onOpenNewChat={onOpenNewChat} />

      <div className="p-2.5">
        <SearchInput filterText={filterText} onFilterChange={setFilterText} />
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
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
    <div className="px-3 py-10 text-center">
      <p className="text-sm font-medium text-muted-foreground">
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
    <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
      <Loader2 className="mr-2 size-4 animate-spin" />
      Loading conversations...
    </div>
  );
}

function ListPaneHeader({ onOpenNewChat }: { onOpenNewChat: () => void }) {
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  return (
    <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
      <div className="flex items-center gap-2">
        <h1 className="text-sm font-semibold">Messages</h1>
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
      <Button type="button" size="sm" variant="outline" onClick={onOpenNewChat}>
        <MessageSquarePlus className="mr-1.5 size-4" />
        New
      </Button>
    </div>
  );
}
