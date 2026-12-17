import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chatService } from "@yaad/core/services/chat-service";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Chat } from "../chat";

vi.mock("@yaad/core/store/use-chat-store");
vi.mock("@yaad/core/store/use-user-store");
vi.mock("@yaad/core/services/chat-service", () => ({
  chatService: {
    getContacts: vi.fn().mockResolvedValue([]),
  },
}));

describe("Chat", () => {
  const mockConnect = vi.fn();
  const mockReset = vi.fn();
  const mockLoadConversations = vi.fn().mockResolvedValue(undefined);
  const mockSelectConversation = vi.fn().mockResolvedValue(undefined);
  const mockLoadMessages = vi.fn().mockResolvedValue(undefined);
  const mockSendMessage = vi.fn();
  const mockRetryMessage = vi.fn();
  const mockClearError = vi.fn();
  const mockAddConversationMember = vi.fn().mockResolvedValue(undefined);
  const mockRemoveConversationMember = vi.fn().mockResolvedValue(undefined);
  const mockUpdateConversationMemberRole = vi.fn().mockResolvedValue(undefined);

  const mockStoreState = (overrides: Record<string, unknown> = {}) => {
    const state = {
      conversations: [
        {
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
              lastReadMessageId: "msg_1",
              lastReadAt: "2026-12-10T10:00:00.000Z",
              joinedAt: "2026-12-10T09:00:00.000Z",
            },
          ],
          lastMessage: {
            id: "msg_1",
            conversationId: "conv_1",
            senderId: "user_1",
            senderEmail: "alice@yaad.app",
            clientMessageId: "c_1",
            body: "Hi Bob",
            createdAt: "2026-12-10T10:00:00.000Z",
            updatedAt: "2026-12-10T10:00:00.000Z",
            status: "sent",
          },
          unreadCount: 0,
        },
      ],
      messagesByConversationId: {
        conv_1: [
          {
            id: "msg_1",
            conversationId: "conv_1",
            senderId: "user_1",
            senderEmail: "alice@yaad.app",
            clientMessageId: "c_1",
            body: "Hi Bob",
            createdAt: "2026-12-10T10:00:00.000Z",
            updatedAt: "2026-12-10T10:00:00.000Z",
            status: "sent",
          },
        ],
      },
      paginationByConversationId: {},
      activeConversationId: "conv_1",
      connectionStatus: "connected",
      isLoadingConversations: false,
      error: null,
      connect: mockConnect,
      reset: mockReset,
      loadConversations: mockLoadConversations,
      selectConversation: mockSelectConversation,
      loadMessages: mockLoadMessages,
      sendMessage: mockSendMessage,
      retryMessage: mockRetryMessage,
      clearError: mockClearError,
      addConversationMember: mockAddConversationMember,
      removeConversationMember: mockRemoveConversationMember,
      updateConversationMemberRole: mockUpdateConversationMemberRole,
      ...overrides,
    };

    vi.mocked(useChatStore).mockImplementation((selector: any) =>
      selector(state),
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = () => {};
  });

  it("prompts signed-out visitors to sign in", () => {
    vi.mocked(useUserStore).mockImplementation((selector: any) =>
      selector({ token: null, userId: null }),
    );
    mockStoreState();

    render(<Chat />);

    expect(screen.getByText(/sign in to use chat/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeDefined();
    expect(mockReset).toHaveBeenCalled();
    expect(mockConnect).not.toHaveBeenCalled();
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it("connects, renders conversations, and sends messages from composer", () => {
    vi.mocked(useUserStore).mockImplementation((selector: any) =>
      selector({ token: "jwt-123", userId: "user_1" }),
    );
    mockStoreState();

    render(<Chat />);

    expect(mockConnect).toHaveBeenCalledWith("jwt-123");
    expect(mockLoadConversations).toHaveBeenCalled();
    expect(screen.getAllByText("bob").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Hi Bob").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Read")).toBeDefined();

    const textarea = screen.getByPlaceholderText(/write a message/i);
    fireEvent.change(textarea, { target: { value: "How are you?" } });
    fireEvent.click(screen.getByLabelText("Send message"));

    expect(mockSendMessage).toHaveBeenCalledWith("conv_1", "How are you?");
  });

  it("retries failed optimistic messages and filters conversations", async () => {
    vi.mocked(useUserStore).mockImplementation((selector: any) =>
      selector({ token: "jwt-123", userId: "user_1" }),
    );
    mockStoreState({
      messagesByConversationId: {
        conv_1: [
          {
            id: "client_fail",
            conversationId: "conv_1",
            senderId: "user_1",
            clientMessageId: "client_fail",
            body: "Offline msg",
            createdAt: "2026-12-10T10:00:00.000Z",
            updatedAt: "2026-12-10T10:00:00.000Z",
            status: "failed",
          },
        ],
      },
    });

    render(<Chat />);

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(mockRetryMessage).toHaveBeenCalledWith("conv_1", "client_fail");

    const filterInput = screen.getByLabelText("Filter conversations");
    fireEvent.change(filterInput, { target: { value: "nonexistent" } });
    expect(await screen.findByText(/no conversations yet/i)).toBeDefined();
  });

  it("pins the composer footer to the bottom with a bounded scrollable thread", () => {
    vi.mocked(useUserStore).mockImplementation((selector: any) =>
      selector({ token: "jwt-123", userId: "user_1" }),
    );
    mockStoreState();

    const { container } = render(<Chat />);

    const section = container.querySelector("section");
    const log = screen.getByRole("log");
    const footer = container.querySelector("footer");

    expect(section?.className).toContain("h-full");
    expect(section?.className).toContain("min-h-0");
    expect(section?.className).toContain("overflow-hidden");
    expect(log.className).toContain("min-h-0");
    expect(log.className).toContain("flex-1");
    expect(footer?.className).toContain("shrink-0");
  });

  it("opens group members dialog to add, kick, and change member roles", async () => {
    vi.mocked(useUserStore).mockImplementation((selector: any) =>
      selector({ token: "jwt-123", userId: "user_1" }),
    );
    vi.mocked(chatService.getContacts).mockResolvedValue([
      {
        userId: "user_3",
        email: "charlie@yaad.app",
        displayName: "charlie",
        isCollaborator: true,
        workspaceNames: ["Team"],
      },
    ]);

    mockStoreState({
      activeConversationId: "conv_group",
      conversations: [
        {
          id: "conv_group",
          type: "group",
          workspaceId: null,
          title: "Design Sync",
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
        },
      ],
      messagesByConversationId: { conv_group: [] },
    });

    render(<Chat />);

    fireEvent.click(screen.getByLabelText("Manage group members"));

    expect(await screen.findByText("Members (2)")).toBeDefined();

    // Open search-and-add member flow via button
    expect(screen.queryByLabelText("Search users to add")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /add member/i }));

    const searchInput = screen.getByLabelText("Search users to add");
    fireEvent.change(searchInput, { target: { value: "charlie" } });

    const addBtn = await screen.findByLabelText("Add charlie@yaad.app");
    fireEvent.click(addBtn);
    await waitFor(() => {
      expect(mockAddConversationMember).toHaveBeenCalledWith(
        "conv_group",
        "user_3",
        "member",
      );
    });

    // Change role
    const roleSelect = screen.getByLabelText("Role for bob@yaad.app");
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    await waitFor(() => {
      expect(mockUpdateConversationMemberRole).toHaveBeenCalledWith(
        "conv_group",
        "user_2",
        "admin",
      );
    });

    // Kick member
    fireEvent.click(screen.getByLabelText("Kick bob@yaad.app"));
    await waitFor(() => {
      expect(mockRemoveConversationMember).toHaveBeenCalledWith(
        "conv_group",
        "user_2",
      );
    });
  });
});
