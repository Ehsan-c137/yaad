import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ChatConversation, ChatMessage } from "../../types/chat.js";
import type { ChatServicePort } from "../chat/types.js";

import { createChatStore } from "../chat/use-chat-store.js";
import { useChatStore } from "../use-chat-store.js";
import { useUserStore } from "../use-user-store.js";

const mockSendMessage = vi.fn(() => true);
const mockSendMarkRead = vi.fn(() => true);

vi.mock("../../lib/chat/chat-ws-client.js", () => ({
  createChatWsClient: vi.fn((options: any) => ({
    connect: vi.fn(() => {
      options.onStatusChange?.("connected");
    }),
    disconnect: vi.fn(),
    isConnected: vi.fn(() => true),
    sendMessage: mockSendMessage,
    sendMarkRead: mockSendMarkRead,
  })),
}));

const sampleConversation = (
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: "conv_1",
  type: "direct",
  workspaceId: null,
  title: null,
  lastMessageAt: "2026-12-10T10:00:00.000Z",
  createdAt: "2026-12-10T09:00:00.000Z",
  updatedAt: "2026-12-10T10:00:00.000Z",
  participants: [
    {
      userId: "user_1",
      email: "alice@yaad.app",
      role: "owner",
      lastReadMessageId: null,
      lastReadAt: null,
      joinedAt: "2026-12-10T09:00:00.000Z",
    },
    {
      userId: "user_2",
      email: "bob@yaad.app",
      role: "member",
      lastReadMessageId: null,
      lastReadAt: null,
      joinedAt: "2026-12-10T09:00:00.000Z",
    },
  ],
  lastMessage: null,
  unreadCount: 0,
  ...overrides,
});

const sampleMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "msg_1",
  conversationId: "conv_1",
  senderId: "user_2",
  senderEmail: "bob@yaad.app",
  clientMessageId: "client_1",
  body: "Hello",
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-10T10:00:00.000Z",
  status: "sent",
  ...overrides,
});

function createMockChatService(
  overrides: Partial<ChatServicePort> = {},
): ChatServicePort {
  return {
    listConversations: vi.fn().mockResolvedValue([]),
    getOrCreateDirectConversation: vi
      .fn()
      .mockResolvedValue(sampleConversation()),
    createConversation: vi.fn().mockResolvedValue(sampleConversation()),
    getMessages: vi.fn().mockResolvedValue({
      messages: [],
      nextCursor: null,
      hasMore: false,
    }),
    markRead: vi.fn().mockResolvedValue({
      conversationId: "conv_1",
      lastReadMessageId: "msg_1",
      lastReadAt: "2026-12-10T10:00:00.000Z",
    }),
    addConversationMember: vi.fn().mockResolvedValue(sampleConversation()),
    removeConversationMember: vi.fn().mockResolvedValue({
      conversationId: "conv_1",
      removedUserId: "user_2",
      conversation: sampleConversation(),
    }),
    updateConversationMemberRole: vi
      .fn()
      .mockResolvedValue(sampleConversation()),
    ...overrides,
  };
}

describe("useChatStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendMessage.mockReturnValue(true);
    mockSendMarkRead.mockReturnValue(true);
    useChatStore.getState().reset();
    useUserStore.getState().setAuth({
      token: "jwt-token",
      userId: "user_1",
      email: "alice@yaad.app",
    });
  });

  it("sends optimistic message and reconciles on message:ack", () => {
    useChatStore.setState({
      conversations: [sampleConversation()],
      activeConversationId: "conv_1",
    });
    useChatStore.getState().connect("jwt-token");

    useChatStore.getState().sendMessage("conv_1", "Hello Bob");

    const pending =
      useChatStore.getState().messagesByConversationId["conv_1"] ?? [];
    expect(pending).toHaveLength(1);
    expect(pending[0].status).toBe("sending");
    expect(pending[0].body).toBe("Hello Bob");
    expect(mockSendMessage).toHaveBeenCalledWith(
      "conv_1",
      pending[0].clientMessageId,
      "Hello Bob",
    );

    const serverMsg: ChatMessage = {
      id: "msg_server_1",
      conversationId: "conv_1",
      senderId: "user_1",
      senderEmail: "alice@yaad.app",
      clientMessageId: pending[0].clientMessageId,
      body: "Hello Bob",
      createdAt: "2026-12-10T10:01:00.000Z",
      updatedAt: "2026-12-10T10:01:00.000Z",
      status: "sent",
    };

    useChatStore.getState().handleWsEvent({
      event: "message:ack",
      data: {
        clientMessageId: pending[0].clientMessageId,
        message: serverMsg,
      },
    });

    const reconciled =
      useChatStore.getState().messagesByConversationId["conv_1"] ?? [];
    expect(reconciled).toHaveLength(1);
    expect(reconciled[0].id).toBe("msg_server_1");
    expect(reconciled[0].status).toBe("sent");
  });

  it("increments unread count for incoming messages in inactive conversations", () => {
    useChatStore.setState({
      conversations: [sampleConversation({ unreadCount: 1 })],
      activeConversationId: null,
    });

    useChatStore.getState().handleWsEvent({
      event: "message:new",
      data: {
        message: {
          id: "msg_from_bob",
          conversationId: "conv_1",
          senderId: "user_2",
          senderEmail: "bob@yaad.app",
          clientMessageId: "bob_c_1",
          body: "Hey Alice",
          createdAt: "2026-12-10T10:05:00.000Z",
          updatedAt: "2026-12-10T10:05:00.000Z",
        },
      },
    });

    const conv = useChatStore.getState().conversations[0];
    expect(conv.unreadCount).toBe(2);
    expect(conv.lastMessage?.body).toBe("Hey Alice");
    expect(
      useChatStore.getState().messagesByConversationId["conv_1"],
    ).toBeUndefined();
  });

  it("auto-marks incoming messages as read when conversation is active", () => {
    useChatStore.setState({
      conversations: [sampleConversation({ unreadCount: 0 })],
      activeConversationId: "conv_1",
    });
    useChatStore.getState().connect("jwt-token");

    useChatStore.getState().handleWsEvent({
      event: "message:new",
      data: {
        message: {
          id: "msg_from_bob_2",
          conversationId: "conv_1",
          senderId: "user_2",
          senderEmail: "bob@yaad.app",
          clientMessageId: "bob_c_2",
          body: "Active ping",
          createdAt: "2026-12-10T10:06:00.000Z",
          updatedAt: "2026-12-10T10:06:00.000Z",
        },
      },
    });

    const conv = useChatStore.getState().conversations[0];
    expect(conv.unreadCount).toBe(0);
    expect(mockSendMarkRead).toHaveBeenCalledWith("conv_1", "msg_from_bob_2");
  });

  it("marks optimistic message failed when offline and supports retry", () => {
    mockSendMessage.mockReturnValueOnce(false).mockReturnValueOnce(true);

    useChatStore.setState({
      conversations: [sampleConversation()],
      activeConversationId: "conv_1",
    });
    useChatStore.getState().connect("jwt-token");
    useChatStore.getState().sendMessage("conv_1", "Retry me");

    const failedMsg = (useChatStore.getState().messagesByConversationId[
      "conv_1"
    ] ?? [])[0];
    expect(failedMsg.status).toBe("failed");

    useChatStore.getState().retryMessage("conv_1", failedMsg.clientMessageId);

    const retriedMsg = (useChatStore.getState().messagesByConversationId[
      "conv_1"
    ] ?? [])[0];
    expect(retriedMsg.status).toBe("sending");
  });

  it("loads messages with pagination and preserves cursor on load failure", async () => {
    const getMessages = vi
      .fn()
      .mockResolvedValueOnce({
        messages: [sampleMessage({ id: "msg_2", clientMessageId: "c_2" })],
        nextCursor: "cursor_1",
        hasMore: true,
      })
      .mockRejectedValueOnce(new Error("Network timeout"))
      .mockResolvedValueOnce({
        messages: [
          sampleMessage({
            id: "msg_1",
            clientMessageId: "c_1",
            createdAt: "2026-12-10T09:59:00.000Z",
          }),
        ],
        nextCursor: null,
        hasMore: false,
      });

    const store = createChatStore({
      chatService: createMockChatService({ getMessages }),
      getUserAuth: () => ({
        token: "jwt-token",
        userId: "user_1",
        email: "alice@yaad.app",
      }),
    });

    await store.getState().loadMessages("conv_1", false);
    expect(store.getState().messagesByConversationId["conv_1"]).toHaveLength(1);
    expect(store.getState().paginationByConversationId["conv_1"]).toEqual({
      nextCursor: "cursor_1",
      hasMore: true,
      isLoading: false,
    });

    await store.getState().loadMessages("conv_1", true);
    expect(store.getState().error).toBe("Network timeout");
    expect(store.getState().paginationByConversationId["conv_1"]).toEqual({
      nextCursor: "cursor_1",
      hasMore: true,
      isLoading: false,
    });

    await store.getState().loadMessages("conv_1", true);
    const msgs = store.getState().messagesByConversationId["conv_1"] ?? [];
    expect(msgs.map((m) => m.id)).toEqual(["msg_1", "msg_2"]);
    expect(store.getState().paginationByConversationId["conv_1"]).toEqual({
      nextCursor: null,
      hasMore: false,
      isLoading: false,
    });
  });

  it("does not mark an old conversation read if selection changed during message load", async () => {
    let resolveConv1!: (value: {
      messages: ChatMessage[];
      nextCursor: string | null;
      hasMore: boolean;
    }) => void;

    const getMessages = vi.fn().mockImplementation((convId: string) => {
      if (convId === "conv_1") {
        return new Promise((resolve) => {
          resolveConv1 = resolve;
        });
      }

      return Promise.resolve({
        messages: [],
        nextCursor: null,
        hasMore: false,
      });
    });

    const markRead = vi.fn().mockResolvedValue({
      conversationId: "conv_1",
      lastReadMessageId: "msg_1",
      lastReadAt: "2026-12-10T10:00:00.000Z",
    });

    const store = createChatStore({
      chatService: createMockChatService({ getMessages, markRead }),
    });

    store.setState({
      conversations: [
        sampleConversation({ id: "conv_1", unreadCount: 3 }),
        sampleConversation({ id: "conv_2", unreadCount: 0 }),
      ],
    });

    const selectConv1 = store.getState().selectConversation("conv_1");
    await store.getState().selectConversation("conv_2");

    resolveConv1({
      messages: [sampleMessage({ id: "msg_1", conversationId: "conv_1" })],
      nextCursor: null,
      hasMore: false,
    });
    await selectConv1;

    expect(store.getState().activeConversationId).toBe("conv_2");
    expect(markRead).not.toHaveBeenCalled();
  });

  it("marks matching pending messages failed on ws error and updates read receipts", () => {
    const store = createChatStore({
      chatService: createMockChatService(),
      getUserAuth: () => ({
        token: "jwt-token",
        userId: "user_1",
        email: "alice@yaad.app",
      }),
    });

    store.setState({
      conversations: [sampleConversation({ unreadCount: 2 })],
      messagesByConversationId: {
        conv_1: [
          sampleMessage({
            id: "c_pending",
            clientMessageId: "c_pending",
            senderId: "user_1",
            status: "sending",
          }),
        ],
      },
    });

    store.getState().handleWsEvent({
      event: "error",
      data: {
        message: "Rate limited",
        clientMessageId: "c_pending",
      },
    });

    expect(store.getState().error).toBe("Rate limited");
    expect(
      store.getState().messagesByConversationId["conv_1"]?.[0].status,
    ).toBe("failed");

    store.getState().handleWsEvent({
      event: "read:updated",
      data: {
        conversationId: "conv_1",
        userId: "user_1",
        lastReadMessageId: "msg_1",
        lastReadAt: "2026-12-10T10:10:00.000Z",
      },
    });

    expect(store.getState().conversations[0].unreadCount).toBe(0);
    expect(
      store.getState().conversations[0].participants[0].lastReadMessageId,
    ).toBe("msg_1");
  });

  it("upserts and selects created conversations", async () => {
    const created = sampleConversation({
      id: "conv_group",
      type: "group",
      title: "Design Sync",
    });
    const createConversation = vi.fn().mockResolvedValue(created);
    const getMessages = vi.fn().mockResolvedValue({
      messages: [],
      nextCursor: null,
      hasMore: false,
    });

    const store = createChatStore({
      chatService: createMockChatService({ createConversation, getMessages }),
    });

    const result = await store.getState().createConversation({
      type: "group",
      title: "Design Sync",
      memberIds: ["user_2"],
    });

    expect(result.id).toBe("conv_group");
    expect(store.getState().activeConversationId).toBe("conv_group");
    expect(store.getState().conversations.map((c) => c.id)).toEqual([
      "conv_group",
    ]);
  });

  it("adds, updates role, kicks members, and handles conversation:removed", async () => {
    const initialGroup = sampleConversation({
      id: "conv_group",
      type: "group",
      title: "Design Sync",
    });

    const withCharlie = sampleConversation({
      id: "conv_group",
      type: "group",
      title: "Design Sync",
      participants: [
        ...initialGroup.participants,
        {
          userId: "user_3",
          email: "charlie@yaad.app",
          role: "member",
          lastReadMessageId: null,
          lastReadAt: null,
          joinedAt: "2026-12-10T11:00:00.000Z",
        },
      ],
    });

    const charlieAdmin = {
      ...withCharlie,
      participants: withCharlie.participants.map((p) =>
        p.userId === "user_3" ? { ...p, role: "admin" as const } : p,
      ),
    };

    const addConversationMember = vi.fn().mockResolvedValue(withCharlie);
    const updateConversationMemberRole = vi
      .fn()
      .mockResolvedValue(charlieAdmin);
    const removeConversationMember = vi.fn().mockResolvedValue({
      conversationId: "conv_group",
      removedUserId: "user_3",
      conversation: initialGroup,
    });

    const store = createChatStore({
      chatService: createMockChatService({
        addConversationMember,
        updateConversationMemberRole,
        removeConversationMember,
      }),
      getUserAuth: () => ({
        token: "jwt-token",
        userId: "user_1",
        email: "alice@yaad.app",
      }),
    });

    store.setState({
      conversations: [initialGroup],
      activeConversationId: "conv_group",
    });

    await store
      .getState()
      .addConversationMember("conv_group", "user_3", "member");
    expect(store.getState().conversations[0].participants).toHaveLength(3);

    await store
      .getState()
      .updateConversationMemberRole("conv_group", "user_3", "admin");
    expect(
      store
        .getState()
        .conversations[0].participants.find((p) => p.userId === "user_3")?.role,
    ).toBe("admin");

    await store.getState().removeConversationMember("conv_group", "user_3");
    expect(store.getState().conversations[0].participants).toHaveLength(2);

    store.getState().handleWsEvent({
      event: "conversation:removed",
      data: { conversationId: "conv_group" },
    });

    expect(store.getState().conversations).toHaveLength(0);
    expect(store.getState().activeConversationId).toBeNull();
  });
});
