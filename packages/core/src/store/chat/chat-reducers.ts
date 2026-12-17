import type {
  ChatConversation,
  ChatMessage,
  ChatMessageStatus,
} from "../../types/chat.ts";
import type { ChatState, ConversationPaginationState } from "./types.ts";

export function createInitialChatData(): Pick<
  ChatState,
  | "activeConversationId"
  | "connectionStatus"
  | "conversations"
  | "error"
  | "isLoadingConversations"
  | "messagesByConversationId"
  | "paginationByConversationId"
> {
  return {
    conversations: [],
    messagesByConversationId: {},
    paginationByConversationId: {},
    activeConversationId: null,
    connectionStatus: "disconnected",
    isLoadingConversations: false,
    error: null,
  };
}

export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function toConfirmedMessage(message: ChatMessage): ChatMessage {
  return { ...message, status: "sent" };
}

export function sortConversations(
  conversations: ChatConversation[],
): ChatConversation[] {
  return [...conversations].sort((a, b) => {
    const timeA = Date.parse(a.lastMessageAt ?? a.createdAt) || 0;
    const timeB = Date.parse(b.lastMessageAt ?? b.createdAt) || 0;
    return timeB - timeA;
  });
}

export function upsertConversation(
  list: ChatConversation[],
  incoming: ChatConversation,
): ChatConversation[] {
  const index = list.findIndex((c) => c.id === incoming.id);
  const next =
    index >= 0
      ? list.map((c, idx) => (idx === index ? incoming : c))
      : [incoming, ...list];

  return sortConversations(next);
}

function omitRecordKey<T>(
  record: Partial<Record<string, T>>,
  keyToRemove: string,
): Partial<Record<string, T>> {
  return Object.fromEntries(
    Object.entries(record).filter(([key]) => key !== keyToRemove),
  );
}

export function applyConversationRemovedState(
  state: Pick<
    ChatState,
    | "activeConversationId"
    | "conversations"
    | "messagesByConversationId"
    | "paginationByConversationId"
  >,
  conversationId: string,
): Pick<
  ChatState,
  | "activeConversationId"
  | "conversations"
  | "messagesByConversationId"
  | "paginationByConversationId"
> {
  return {
    conversations: state.conversations.filter((c) => c.id !== conversationId),
    activeConversationId:
      state.activeConversationId === conversationId
        ? null
        : state.activeConversationId,
    messagesByConversationId: omitRecordKey(
      state.messagesByConversationId,
      conversationId,
    ),
    paginationByConversationId: omitRecordKey(
      state.paginationByConversationId,
      conversationId,
    ),
  };
}

export function reconcileMessageList(
  existing: ChatMessage[],
  incoming: ChatMessage,
): ChatMessage[] {
  const confirmed = toConfirmedMessage(incoming);
  const matchIdx = existing.findIndex(
    (m) =>
      m.clientMessageId === confirmed.clientMessageId || m.id === confirmed.id,
  );

  if (matchIdx >= 0) {
    return existing.map((m, idx) => (idx === matchIdx ? confirmed : m));
  }

  return [...existing, confirmed];
}

export function mergeServerMessages(
  existing: ChatMessage[],
  serverMessages: ChatMessage[],
  prepend: boolean,
): ChatMessage[] {
  const byClientId = new Map<string, ChatMessage>();

  for (const msg of serverMessages) {
    byClientId.set(msg.clientMessageId, toConfirmedMessage(msg));
  }

  const pendingLocal = existing.filter(
    (m) =>
      (m.status === "sending" || m.status === "failed") &&
      !byClientId.has(m.clientMessageId),
  );

  const mergedBase = prepend
    ? [...serverMessages, ...existing]
    : [...existing, ...serverMessages];

  const seen = new Set<string>();
  const deduped: ChatMessage[] = [];

  for (const msg of mergedBase) {
    if (msg.status === "sending" || msg.status === "failed") continue;

    const key = msg.clientMessageId || msg.id;
    if (seen.has(key)) continue;

    seen.add(key);
    deduped.push(toConfirmedMessage(msg));
  }

  deduped.sort((a, b) => {
    const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  return [...deduped, ...pendingLocal];
}

export function applyConversationLastMessage(
  conversations: ChatConversation[],
  message: ChatMessage,
  unreadDelta = 0,
): ChatConversation[] {
  return sortConversations(
    conversations.map((c) =>
      c.id === message.conversationId
        ? {
            ...c,
            lastMessage: message,
            lastMessageAt: message.createdAt,
            unreadCount: c.unreadCount + unreadDelta,
          }
        : c,
    ),
  );
}

export function applyReadUpdate(
  conversations: ChatConversation[],
  update: {
    conversationId: string;
    userId: string;
    lastReadMessageId: string;
    lastReadAt: string;
  },
  currentUserId: string | null,
): ChatConversation[] {
  return conversations.map((c) => {
    if (c.id !== update.conversationId) return c;

    return {
      ...c,
      unreadCount: update.userId === currentUserId ? 0 : c.unreadCount,
      participants: c.participants.map((p) =>
        p.userId === update.userId
          ? {
              ...p,
              lastReadMessageId: update.lastReadMessageId,
              lastReadAt: update.lastReadAt,
            }
          : p,
      ),
    };
  });
}

export function markMessagesFailedByClientId(
  messagesByConversationId: Partial<Record<string, ChatMessage[]>>,
  clientMessageId: string,
): Partial<Record<string, ChatMessage[]>> {
  const updatedMap = { ...messagesByConversationId };

  for (const [convId, msgs] of Object.entries(updatedMap)) {
    if (!msgs) continue;
    if (msgs.some((m) => m.clientMessageId === clientMessageId)) {
      updatedMap[convId] = updateMessageStatusByClientId(
        msgs,
        clientMessageId,
        "failed",
      );
    }
  }

  return updatedMap;
}

export function updateMessageStatusByClientId(
  messages: ChatMessage[],
  clientMessageId: string,
  status: ChatMessageStatus,
): ChatMessage[] {
  return messages.map((m) =>
    m.clientMessageId === clientMessageId ? { ...m, status } : m,
  );
}

export function findLatestSentMessage(
  messages: ChatMessage[],
): ChatMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];

    if (msg.status !== "sending" && msg.status !== "failed") {
      return msg;
    }
  }

  return undefined;
}

export function withConversationPagination(
  paginationByConversationId: Partial<
    Record<string, ConversationPaginationState>
  >,
  conversationId: string,
  patch: Partial<ConversationPaginationState>,
): Partial<Record<string, ConversationPaginationState>> {
  const prev = paginationByConversationId[conversationId];
  return {
    ...paginationByConversationId,
    [conversationId]: {
      nextCursor: prev?.nextCursor ?? null,
      hasMore: prev?.hasMore ?? false,
      isLoading: prev?.isLoading ?? false,
      ...patch,
    },
  };
}

export function applyAckMessageState(
  state: Pick<ChatState, "conversations" | "messagesByConversationId">,
  message: ChatMessage,
): Pick<ChatState, "conversations" | "messagesByConversationId"> {
  const confirmed = toConfirmedMessage(message);
  return {
    messagesByConversationId: {
      ...state.messagesByConversationId,
      [confirmed.conversationId]: reconcileMessageList(
        state.messagesByConversationId[confirmed.conversationId] ?? [],
        confirmed,
      ),
    },
    conversations: applyConversationLastMessage(state.conversations, confirmed),
  };
}

export function applyIncomingMessageState(
  state: Pick<
    ChatState,
    "activeConversationId" | "conversations" | "messagesByConversationId"
  >,
  message: ChatMessage,
  currentUserId: string | null,
): Partial<Pick<ChatState, "conversations" | "messagesByConversationId">> {
  const confirmed = toConfirmedMessage(message);
  const isActive = state.activeConversationId === confirmed.conversationId;
  const isFromOther =
    Boolean(currentUserId) && confirmed.senderId !== currentUserId;
  const existing = state.messagesByConversationId[confirmed.conversationId];

  const nextMsgs =
    Boolean(existing) || isActive
      ? reconcileMessageList(existing ?? [], confirmed)
      : undefined;

  return {
    ...(nextMsgs
      ? {
          messagesByConversationId: {
            ...state.messagesByConversationId,
            [confirmed.conversationId]: nextMsgs,
          },
        }
      : {}),
    conversations: applyConversationLastMessage(
      state.conversations,
      confirmed,
      isFromOther && !isActive ? 1 : 0,
    ),
  };
}
