export type ChatConversationType = "direct" | "group" | "workspace";

export type ChatParticipantRole = "admin" | "member" | "owner";

export type ChatMessageStatus = "failed" | "sending" | "sent";

export interface ChatContact {
  userId: string;
  email: string;
  displayName: string;
  isCollaborator: boolean;
  workspaceNames: string[];
}

export interface ChatParticipant {
  userId: string;
  email: string;
  role: ChatParticipantRole;
  lastReadMessageId: string | null;
  lastReadAt: string | null;
  joinedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderEmail?: string;
  clientMessageId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  /** Client-only optimistic delivery state */
  status?: ChatMessageStatus;
}

export interface ChatConversation {
  id: string;
  type: ChatConversationType;
  workspaceId: string | null;
  title: string | null;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
  participants: ChatParticipant[];
  lastMessage: ChatMessage | null;
  unreadCount: number;
}

export interface PaginatedMessagesResponse {
  messages: ChatMessage[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CreateDirectConversationRequest {
  targetUserId: string;
}

export interface CreateConversationRequest {
  type: "group" | "workspace";
  title: string;
  workspaceId?: string;
  memberIds: string[];
}

export interface MarkConversationReadRequest {
  lastReadMessageId: string;
}

export interface AddConversationMemberRequest {
  userId: string;
  role?: ChatParticipantRole;
}

export interface UpdateConversationMemberRoleRequest {
  role: ChatParticipantRole;
}

export interface RemoveConversationMemberResponse {
  conversationId: string;
  removedUserId: string;
  conversation: ChatConversation | null;
}

export type ChatWsClientEvent =
  | { event: "auth"; data: { token: string } }
  | {
      event: "message:read";
      data: { conversationId: string; lastReadMessageId: string };
    }
  | {
      event: "message:send";
      data: { conversationId: string; clientMessageId: string; body: string };
    }
  | { event: "ping" };

export type ChatWsServerEvent =
  | { event: "auth:ok"; data: { userId: string } }
  | { event: "conversation:removed"; data: { conversationId: string } }
  | { event: "conversation:upsert"; data: { conversation: ChatConversation } }
  | {
      event: "error";
      data: { message: string; clientMessageId?: string; code?: string };
    }
  | {
      event: "message:ack";
      data: { clientMessageId: string; message: ChatMessage };
    }
  | { event: "message:new"; data: { message: ChatMessage } }
  | { event: "pong" }
  | {
      event: "read:updated";
      data: {
        conversationId: string;
        userId: string;
        lastReadMessageId: string;
        lastReadAt: string;
      };
    };
