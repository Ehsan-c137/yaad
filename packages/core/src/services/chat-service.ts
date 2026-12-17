import type {
  AddConversationMemberRequest,
  ChatContact,
  ChatConversation,
  CreateConversationRequest,
  CreateDirectConversationRequest,
  MarkConversationReadRequest,
  PaginatedMessagesResponse,
  RemoveConversationMemberResponse,
  UpdateConversationMemberRoleRequest,
} from "../types/chat.ts";

import { getDefaultApiBaseUrl } from "../constants/endpoints.ts";
import { useUserStore } from "../store/use-user-store.ts";

export interface ChatServiceOptions {
  baseUrl?: string;
  getToken?: () => string | null;
  fetchFn?: typeof fetch;
}

export class ChatService {
  private readonly explicitBaseUrl?: string;
  private readonly getToken: () => string | null;
  private readonly fetchFn: typeof fetch;

  constructor(options: ChatServiceOptions = {}) {
    this.explicitBaseUrl = options.baseUrl;
    this.getToken = options.getToken ?? (() => useUserStore.getState().token);
    this.fetchFn = options.fetchFn ?? fetch.bind(globalThis);
  }

  private getBaseUrl(): string {
    return this.explicitBaseUrl ?? getDefaultApiBaseUrl();
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getToken();

    if (!token) {
      throw new Error("Authentication required");
    }

    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    headers.set("Authorization", `Bearer ${token}`);

    const res = await this.fetchFn(`${this.getBaseUrl()}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      const err = await res
        .json()
        .catch(() => ({ message: res.statusText || "Request failed" }));
      throw new Error(err.message ?? "Chat request failed");
    }

    return (await res.json()) as T;
  }

  async getContacts(query?: string): Promise<ChatContact[]> {
    const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    return this.request<ChatContact[]>(`/chat/contacts${qs}`);
  }

  async listConversations(): Promise<ChatConversation[]> {
    return this.request<ChatConversation[]>("/chat/conversations");
  }

  async getOrCreateDirectConversation(
    payload: CreateDirectConversationRequest,
  ): Promise<ChatConversation> {
    return this.request<ChatConversation>("/chat/conversations/direct", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async createConversation(
    payload: CreateConversationRequest,
  ): Promise<ChatConversation> {
    return this.request<ChatConversation>("/chat/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async getMessages(
    conversationId: string,
    cursor?: string,
    limit = 50,
  ): Promise<PaginatedMessagesResponse> {
    const params = new URLSearchParams({ limit: String(limit) });

    if (cursor) {
      params.set("cursor", cursor);
    }

    return this.request<PaginatedMessagesResponse>(
      `/chat/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
    );
  }

  async markRead(
    conversationId: string,
    payload: MarkConversationReadRequest,
  ): Promise<{
    conversationId: string;
    lastReadMessageId: string;
    lastReadAt: string;
  }> {
    return this.request(
      `/chat/conversations/${encodeURIComponent(conversationId)}/read`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  }

  async addConversationMember(
    conversationId: string,
    payload: AddConversationMemberRequest,
  ): Promise<ChatConversation> {
    return this.request<ChatConversation>(
      `/chat/conversations/${encodeURIComponent(conversationId)}/members`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  }

  async removeConversationMember(
    conversationId: string,
    memberUserId: string,
  ): Promise<RemoveConversationMemberResponse> {
    return this.request<RemoveConversationMemberResponse>(
      `/chat/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(memberUserId)}`,
      {
        method: "DELETE",
      },
    );
  }

  async updateConversationMemberRole(
    conversationId: string,
    memberUserId: string,
    payload: UpdateConversationMemberRoleRequest,
  ): Promise<ChatConversation> {
    return this.request<ChatConversation>(
      `/chat/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(memberUserId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  }
}

export const chatService = new ChatService();
