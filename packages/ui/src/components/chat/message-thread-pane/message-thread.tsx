import type { ChatConversation } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

import { isMessageReadByPeer } from "../chat-helpers";
import {
  createMockMessages,
  isDevPreviewEnvironment,
  MOCK_USER_ID,
} from "../mock-chat-data";
import { MessageItem } from "./message-item";

const BOTTOM_STICKY_THRESHOLD_PX = 120;

interface MessageThreadProps {
  conversation: ChatConversation;
}

export function MessageThread({ conversation }: MessageThreadProps) {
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

  const currentUserId = useUserStore((s) => s.userId);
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

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4"
    >
      {activePagination?.hasMore ? (
        <div className="flex justify-center pb-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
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
      ) : messages.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center text-xs text-muted-foreground">
          <span>No messages yet. Say hello!</span>
          {isDevPreviewEnvironment() ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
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
        messages.map((msg, idx) => {
          const isMine = msg.senderId === currentUserId;
          const prevMsg = idx > 0 ? messages[idx - 1] : undefined;
          const showSenderLabel =
            !isMine &&
            conversation.type !== "direct" &&
            prevMsg?.senderId !== msg.senderId;
          const isRead = isMessageReadByPeer(conversation, msg, currentUserId);

          return (
            <MessageItem
              key={msg.id}
              msg={msg}
              isMine={isMine}
              showSenderLabel={showSenderLabel}
              isRead={isRead}
              onRetry={() => {
                retryMessage(conversationId, msg.clientMessageId);
              }}
            />
          );
        })
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
