import type { ChatConversation } from "@yaad/core/types/chat";

import { Hash, Users } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import {
  formatMessageTime,
  getConversationDisplayTitle,
  getInitials,
} from "./chat-helpers";

interface ConversationListProps {
  conversations: ChatConversation[];
  onSelectConversation: (conversationId: string) => void;
  currentUserId: string | null;
  activeConversationId: string | null;
}

export function ConversationList({
  conversations,
  onSelectConversation,
  currentUserId,
  activeConversationId,
}: ConversationListProps) {
  return conversations.map((conv) => {
    const title = getConversationDisplayTitle(conv, currentUserId);
    const isSelected = conv.id === activeConversationId;

    return (
      <button
        key={conv.id}
        type="button"
        aria-current={isSelected ? "true" : undefined}
        onClick={() => onSelectConversation(conv.id)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
          isSelected ? "bg-muted text-foreground" : "hover:bg-muted/60",
        )}
      >
        <Avatar size="default">
          <AvatarFallback>
            {conv.type === "workspace" ? (
              <Hash className="size-3.5" />
            ) : conv.type === "group" ? (
              <Users className="size-3.5" />
            ) : (
              getInitials(title)
            )}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium">{title}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {formatMessageTime(
                conv.lastMessage?.createdAt ?? conv.lastMessageAt,
              )}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs text-muted-foreground">
              {conv.lastMessage?.body ?? "No messages yet"}
            </span>
            {conv.unreadCount > 0 ? (
              <Badge className="h-4 min-w-4 px-1.5 text-[10px]">
                {conv.unreadCount}
              </Badge>
            ) : null}
          </div>
        </div>
      </button>
    );
  });
}
