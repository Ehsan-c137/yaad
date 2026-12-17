import type { ChatConversation } from "@yaad/core/types/chat";

import { Check, CheckCheck, Hash, Users } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import {
  formatMessageTime,
  getAvatarColorClass,
  getConversationDisplayTitle,
  getInitials,
  isMessageReadByPeer,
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
    const avatarBg = getAvatarColorClass(conv.id);
    const { lastMessage } = conv;
    const isOwnLastMessage = Boolean(
      lastMessage && currentUserId && lastMessage.senderId === currentUserId,
    );
    const isLastMessageRead =
      lastMessage && isOwnLastMessage
        ? isMessageReadByPeer(conv, lastMessage, currentUserId)
        : false;

    return (
      <button
        key={conv.id}
        type="button"
        aria-current={isSelected ? "true" : undefined}
        onClick={() => onSelectConversation(conv.id)}
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all",
          isSelected
            ? "bg-[#2b7de9]/15 text-foreground ring-1 ring-[#2b7de9]/25 dark:bg-[#3478f6]/20 dark:ring-[#3478f6]/30"
            : "hover:bg-muted/70 active:scale-[0.99] dark:hover:bg-white/6",
        )}
      >
        <Avatar size="default" className="size-11 shrink-0">
          <AvatarFallback
            className={cn("text-xs font-semibold text-white", avatarBg)}
          >
            {conv.type === "workspace" ? (
              <Hash className="size-4.5" />
            ) : conv.type === "group" ? (
              <Users className="size-4.5" />
            ) : (
              getInitials(title)
            )}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold">{title}</span>
            <span className="flex shrink-0 items-center gap-1 text-[11px]">
              {isOwnLastMessage ? (
                isLastMessageRead ? (
                  <CheckCheck className="size-3.5 text-[#2b7de9] dark:text-[#5b9bff]" />
                ) : (
                  <Check className="size-3.5 text-muted-foreground" />
                )
              ) : null}
              <span
                className={cn(
                  conv.unreadCount > 0
                    ? "font-medium text-[#2b7de9] dark:text-[#5b9bff]"
                    : "text-muted-foreground",
                )}
              >
                {formatMessageTime(
                  lastMessage?.createdAt ?? conv.lastMessageAt,
                )}
              </span>
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs text-muted-foreground">
              {lastMessage?.body ?? "No messages yet"}
            </span>
            {conv.unreadCount > 0 ? (
              <Badge className="h-5 min-w-5 rounded-full bg-[#2b7de9] px-1.5 text-[10px] font-semibold text-white dark:bg-[#3478f6]">
                {conv.unreadCount}
              </Badge>
            ) : null}
          </div>
        </div>
      </button>
    );
  });
}
