import type { ChatConversation, ChatMessage } from "@yaad/core/types/chat";

export const MOCK_CONVERSATION_ID = "conv_mock_direct";
export const MOCK_USER_ID = "user_mock_self";
const MOCK_PEER_SARA = "user_mock_sara";
const MOCK_PEER_ALEX = "user_mock_alex";

export function isDevPreviewEnvironment(): boolean {
  const nodeEnv =
    typeof process !== "undefined" ? process.env.NODE_ENV : undefined;
  const viteEnv = import.meta.env as
    { DEV?: boolean; MODE?: string } | undefined;

  if (nodeEnv === "test" || viteEnv?.MODE === "test") {
    return false;
  }

  if (nodeEnv) {
    return nodeEnv === "development";
  }

  return Boolean(viteEnv?.DEV && viteEnv.MODE !== "test");
}

export function createMockMessages(
  conversationId: string,
  currentUserId: string,
): ChatMessage[] {
  const now = Date.now();
  const lines = [
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "Hey! Did you get a chance to test the mobile chat layout?",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "Just pushed a fix for it.",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "The bottom dock should now stay hidden inside chat, and the composer should stay pinned to the bottom.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "Nice! Let's send enough messages to make sure the thread scrolls properly.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "Especially on smaller mobile viewports when the list overflows.",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "Agreed. Testing long message threads is the best way to verify flex min-h-0 constraints.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "Also checking safe-area bottom padding on iOS / Android.",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "Added env(safe-area-inset-bottom) padding on the footer too.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "How does it behave when you type a multi-line message?",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "The textarea grows up to max-h-32 without pushing the header off-screen.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "And when you scroll up to read older messages?",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "Only the message list scrolls; header and input stay fixed in place.",
    },
    {
      fromSelf: false,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      text: "Looks super clean!",
    },
    {
      fromSelf: true,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      text: "Try typing a message below to test it live.",
    },
  ];

  return lines.map((entry, index) => {
    const timestamp = new Date(
      now - (lines.length - index) * 60_000,
    ).toISOString();
    const id = `msg_mock_${conversationId}_${index + 1}`;

    return {
      id,
      conversationId,
      senderId: entry.senderId,
      senderEmail: entry.senderEmail,
      clientMessageId: `client_mock_${conversationId}_${index + 1}`,
      body: entry.text,
      createdAt: timestamp,
      updatedAt: timestamp,
      status: "sent",
    };
  });
}

export function createMockChatData(currentUserId: string): {
  conversations: ChatConversation[];
  messagesByConversationId: Record<string, ChatMessage[]>;
} {
  const now = Date.now();
  const directMessages = createMockMessages(
    MOCK_CONVERSATION_ID,
    currentUserId,
  );
  const directLast = directMessages.at(-1) ?? null;
  const directTs = directLast?.createdAt ?? new Date(now).toISOString();

  const groupConvId = "conv_mock_group";
  const groupMessages: ChatMessage[] = [
    {
      id: "msg_mock_group_1",
      conversationId: groupConvId,
      senderId: MOCK_PEER_ALEX,
      senderEmail: "alex@yaad.app",
      clientMessageId: "client_mock_group_1",
      body: "Morning team — syncing notes and calendar updates for today.",
      createdAt: new Date(now - 900_000).toISOString(),
      updatedAt: new Date(now - 900_000).toISOString(),
      status: "sent",
    },
    {
      id: "msg_mock_group_2",
      conversationId: groupConvId,
      senderId: MOCK_PEER_SARA,
      senderEmail: "sara@yaad.app",
      clientMessageId: "client_mock_group_2",
      body: "Mobile chat composer fixes look ready for review.",
      createdAt: new Date(now - 300_000).toISOString(),
      updatedAt: new Date(now - 300_000).toISOString(),
      status: "sent",
    },
  ];
  const groupLast = groupMessages.at(-1) ?? null;
  const groupTs = groupLast?.createdAt ?? new Date(now - 300_000).toISOString();

  const workspaceConvId = "conv_mock_workspace";
  const workspaceMessages: ChatMessage[] = [
    {
      id: "msg_mock_ws_1",
      conversationId: workspaceConvId,
      senderId: currentUserId,
      senderEmail: "you@yaad.app",
      clientMessageId: "client_mock_ws_1",
      body: "Welcome to the workspace channel!",
      createdAt: new Date(now - 1_800_000).toISOString(),
      updatedAt: new Date(now - 1_800_000).toISOString(),
      status: "sent",
    },
  ];
  const workspaceLast = workspaceMessages.at(-1) ?? null;
  const workspaceTs =
    workspaceLast?.createdAt ?? new Date(now - 1_800_000).toISOString();

  const conversations: ChatConversation[] = [
    {
      id: MOCK_CONVERSATION_ID,
      type: "direct",
      workspaceId: null,
      title: null,
      lastMessageAt: directTs,
      createdAt: directMessages[0]?.createdAt ?? directTs,
      updatedAt: directTs,
      participants: [
        {
          userId: currentUserId,
          email: "you@yaad.app",
          role: "owner",
          lastReadMessageId: directLast?.id ?? null,
          lastReadAt: directTs,
          joinedAt: directTs,
        },
        {
          userId: MOCK_PEER_SARA,
          email: "sara@yaad.app",
          role: "member",
          lastReadMessageId: directLast?.id ?? null,
          lastReadAt: directTs,
          joinedAt: directTs,
        },
      ],
      lastMessage: directLast,
      unreadCount: 0,
    },
    {
      id: groupConvId,
      type: "group",
      workspaceId: null,
      title: "Product Sync",
      lastMessageAt: groupTs,
      createdAt: groupMessages[0]?.createdAt ?? groupTs,
      updatedAt: groupTs,
      participants: [
        {
          userId: currentUserId,
          email: "you@yaad.app",
          role: "owner",
          lastReadMessageId: null,
          lastReadAt: null,
          joinedAt: groupTs,
        },
        {
          userId: MOCK_PEER_SARA,
          email: "sara@yaad.app",
          role: "member",
          lastReadMessageId: null,
          lastReadAt: null,
          joinedAt: groupTs,
        },
        {
          userId: MOCK_PEER_ALEX,
          email: "alex@yaad.app",
          role: "member",
          lastReadMessageId: null,
          lastReadAt: null,
          joinedAt: groupTs,
        },
      ],
      lastMessage: groupLast,
      unreadCount: 2,
    },
    {
      id: workspaceConvId,
      type: "workspace",
      workspaceId: "ws_personal",
      title: "General",
      lastMessageAt: workspaceTs,
      createdAt: workspaceMessages[0]?.createdAt ?? workspaceTs,
      updatedAt: workspaceTs,
      participants: [
        {
          userId: currentUserId,
          email: "you@yaad.app",
          role: "owner",
          lastReadMessageId: workspaceLast?.id ?? null,
          lastReadAt: workspaceTs,
          joinedAt: workspaceTs,
        },
      ],
      lastMessage: workspaceLast,
      unreadCount: 0,
    },
  ];

  return {
    conversations,
    messagesByConversationId: {
      [MOCK_CONVERSATION_ID]: directMessages,
      [groupConvId]: groupMessages,
      [workspaceConvId]: workspaceMessages,
    },
  };
}
