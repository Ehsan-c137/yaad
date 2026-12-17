import type {
  ChatConnectionStatus,
  ChatWsClientOptions,
} from "../../lib/chat/chat-ws-client.js";
import type { ChatService } from "../../services/chat-service.js";
import type {
  ChatConversation,
  ChatMessage,
  ChatParticipantRole,
  ChatWsServerEvent,
  CreateConversationRequest,
} from "../../types/chat.js";

export interface ConversationPaginationState {
  nextCursor: string | null;
  hasMore: boolean;
  isLoading: boolean;
}

export interface ChatUserAuth {
  token: string | null;
  userId: string | null;
  email: string | null;
}

export interface ChatSocketClientLike {
  connect: () => void;
  disconnect: () => void;
  sendMessage: (
    conversationId: string,
    clientMessageId: string,
    body: string,
  ) => boolean;
  sendMarkRead: (conversationId: string, lastReadMessageId: string) => boolean;
}

export interface ChatSocketCallbacks {
  onEvent: (event: ChatWsServerEvent) => void;
  onStatusChange: (status: ChatConnectionStatus) => void;
  onReconnected: () => void;
}

export interface ChatSocketSession {
  connect: (token: string, callbacks: ChatSocketCallbacks) => void;
  disconnect: () => void;
  sendMessage: (
    conversationId: string,
    clientMessageId: string,
    body: string,
  ) => boolean;
  sendMarkRead: (conversationId: string, lastReadMessageId: string) => boolean;
}

export type ChatServicePort = Pick<
  ChatService,
  | "addConversationMember"
  | "createConversation"
  | "getMessages"
  | "getOrCreateDirectConversation"
  | "listConversations"
  | "markRead"
  | "removeConversationMember"
  | "updateConversationMemberRole"
>;

export interface ChatStoreDeps {
  chatService: ChatServicePort;
  createWsClient: (options: ChatWsClientOptions) => ChatSocketClientLike;
  getWsUrl: () => string;
  getUserAuth: () => ChatUserAuth;
  createId: () => string;
}

export interface ChatConnectionSlice {
  connectionStatus: ChatConnectionStatus;
  error: string | null;

  connect: (token?: string) => void;
  disconnect: () => void;
  reset: () => void;
  clearError: () => void;
  handleWsEvent: (event: ChatWsServerEvent) => void;
}

export interface ChatConversationSlice {
  conversations: ChatConversation[];
  activeConversationId: string | null;
  isLoadingConversations: boolean;

  loadConversations: () => Promise<void>;
  selectConversation: (conversationId: string | null) => Promise<void>;
  startDirectConversation: (targetUserId: string) => Promise<ChatConversation>;
  createConversation: (
    payload: CreateConversationRequest,
  ) => Promise<ChatConversation>;
  markConversationRead: (
    conversationId: string,
    lastReadMessageId: string,
  ) => Promise<void>;
  addConversationMember: (
    conversationId: string,
    userId: string,
    role?: ChatParticipantRole,
  ) => Promise<ChatConversation>;
  removeConversationMember: (
    conversationId: string,
    memberUserId: string,
  ) => Promise<void>;
  updateConversationMemberRole: (
    conversationId: string,
    memberUserId: string,
    role: ChatParticipantRole,
  ) => Promise<ChatConversation>;
}

export interface ChatMessageSlice {
  messagesByConversationId: Partial<Record<string, ChatMessage[]>>;
  paginationByConversationId: Partial<
    Record<string, ConversationPaginationState>
  >;

  loadMessages: (conversationId: string, loadOlder?: boolean) => Promise<void>;
  sendMessage: (conversationId: string, body: string) => void;
  retryMessage: (conversationId: string, clientMessageId: string) => void;
}

export type ChatState = ChatConnectionSlice &
  ChatConversationSlice &
  ChatMessageSlice;
