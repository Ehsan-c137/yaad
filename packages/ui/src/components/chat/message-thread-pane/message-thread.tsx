import type { ChatConversation } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { Loader2 } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef } from "react";

import {
  formatDateSeparator,
  isMessageReadByPeer,
  isSameCalendarDay,
} from "../chat-helpers";
import {
  createMockMessages,
  isDevPreviewEnvironment,
  MOCK_USER_ID,
} from "../mock-chat-data";
import { MessageItem } from "./message-item";

const BOTTOM_STICKY_THRESHOLD_PX = 120;

interface MessageThreadProps {
  conversation: ChatConversation;
  searchQuery?: string;
}

export function MessageThread({
  conversation,
  searchQuery = "",
}: MessageThreadProps) {
  const conversationId = conversation.id;

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevConvIdRef = useRef<string | null>(null);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const isNearBottomRef = useRef(true);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useChatStore((s) => s.loadMessages);
  const paginationByConversationId = useChatStore(
    (s) => s.paginationByConversationId,
  );
  const retryMessage = useChatStore((s) => s.retryMessage);

  const userId = useUserStore((s) => s.userId);
  const currentUserId =
    userId ?? (isDevPreviewEnvironment() ? MOCK_USER_ID : null);
  const activePagination = conversationId
    ? paginationByConversationId[conversationId]
    : undefined;

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= BOTTOM_STICKY_THRESHOLD_PX;
  };

  const messagesByConversationId = useChatStore(
    (s) => s.messagesByConversationId,
  );
  const messages = useMemo(
    () =>
      conversationId ? (messagesByConversationId[conversationId] ?? []) : [],
    [messagesByConversationId, conversationId],
  );

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.body.toLowerCase().includes(q));
  }, [messages, searchQuery]);

  useEffect(() => {
    const lastMsg = messages.at(-1);
    const lastMsgKey = lastMsg ? lastMsg.clientMessageId || lastMsg.id : null;
    const switchedConversation = prevConvIdRef.current !== conversationId;
    const hasNewBottomMessage =
      lastMsgKey !== null && prevLastMsgIdRef.current !== lastMsgKey;

    prevConvIdRef.current = conversationId;
    prevLastMsgIdRef.current = lastMsgKey;

    if (!conversationId || messages.length === 0) return;

    const sentByCurrentUser = lastMsg?.senderId === currentUserId;

    if (
      switchedConversation ||
      (hasNewBottomMessage && (isNearBottomRef.current || sentByCurrentUser))
    ) {
      messagesEndRef.current?.scrollIntoView({
        behavior: switchedConversation ? "auto" : "smooth",
      });
    }
  }, [conversationId, messages, currentUserId]);

  const showPeerAvatars = conversation.type !== "direct";

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pt-16 pb-20"
    >
      {activePagination?.hasMore ? (
        <div className="flex justify-center pb-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="rounded-full bg-background/60 backdrop-blur-md"
            disabled={activePagination.isLoading}
            onClick={() => void loadMessages(conversationId, true)}
          >
            {activePagination.isLoading ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : null}
            Load older messages
          </Button>
        </div>
      ) : null}

      {activePagination?.isLoading && messages.length === 0 ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Loading messages...
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center text-xs text-muted-foreground">
          <span className="rounded-full bg-background/70 px-3.5 py-1.5 backdrop-blur-md dark:bg-white/10">
            {searchQuery.trim()
              ? "No matching messages"
              : "No messages yet. Say hello!"}
          </span>
          {!searchQuery.trim() && isDevPreviewEnvironment() ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => {
                const mockMsgs = createMockMessages(
                  conversationId,
                  currentUserId ?? MOCK_USER_ID,
                );
                useChatStore.setState((state) => ({
                  messagesByConversationId: {
                    ...state.messagesByConversationId,
                    [conversationId]: mockMsgs,
                  },
                }));
              }}
            >
              Load mock messages
            </Button>
          ) : null}
        </div>
      ) : (
        visibleMessages.map((msg, idx) => {
          const isMine = msg.senderId === currentUserId;
          const prevMsg = idx > 0 ? visibleMessages[idx - 1] : undefined;
          const nextMsg =
            idx < visibleMessages.length - 1
              ? visibleMessages[idx + 1]
              : undefined;
          const showDatePill =
            !prevMsg || !isSameCalendarDay(prevMsg.createdAt, msg.createdAt);
          const showSenderLabel =
            !isMine &&
            conversation.type !== "direct" &&
            (showDatePill || prevMsg.senderId !== msg.senderId);
          const isGroupTail =
            nextMsg?.senderId !== msg.senderId ||
            !isSameCalendarDay(msg.createdAt, nextMsg.createdAt);
          const isRead = isMessageReadByPeer(conversation, msg, currentUserId);

          return (
            <Fragment key={msg.id}>
              {showDatePill ? (
                <div className="my-2 flex justify-center">
                  <span className="rounded-full border border-border/40 bg-background/75 px-3 py-0.5 text-[11px] font-medium text-foreground/80 backdrop-blur-md dark:border-white/10 dark:bg-[#1a1c22]/80">
                    {formatDateSeparator(msg.createdAt)}
                  </span>
                </div>
              ) : null}

              <MessageItem
                msg={msg}
                isMine={isMine}
                showSenderLabel={showSenderLabel}
                showAvatar={showPeerAvatars}
                isGroupTail={isGroupTail}
                isRead={isRead}
                onRetry={() => {
                  retryMessage(conversationId, msg.clientMessageId);
                }}
              />
            </Fragment>
          );
        })
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
