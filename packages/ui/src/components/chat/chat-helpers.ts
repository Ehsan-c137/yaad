import type { ChatConversation, ChatMessage } from "@yaad/core/types/chat";

export function formatEmailName(email: string): string {
  const local = email.split("@")[0];
  return local ? local : email;
}

export function getConversationDisplayTitle(
  conversation: ChatConversation,
  currentUserId: string | null,
): string {
  if (conversation.type === "direct") {
    const peer = conversation.participants.find(
      (p) => p.userId !== currentUserId,
    );
    return peer ? formatEmailName(peer.email) : "Direct Message";
  }

  return conversation.title?.trim() ?? "Untitled Channel";
}

export function getConversationSubtitle(
  conversation: ChatConversation,
  currentUserId: string | null,
): string {
  if (conversation.type === "direct") {
    const peer = conversation.participants.find(
      (p) => p.userId !== currentUserId,
    );
    return peer?.email ?? "";
  }

  const count = conversation.participants.length;
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function getInitials(label: string): string {
  const cleaned = label.trim();
  if (!cleaned) return "?";

  const parts = cleaned.split(/[\s\-._]+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return cleaned.slice(0, 2).toUpperCase();
}

export function formatMessageTime(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function isMessageReadByPeer(
  conversation: ChatConversation | undefined,
  message: ChatMessage,
  currentUserId: string | null,
): boolean {
  if (!conversation || message.senderId !== currentUserId) return false;
  if (message.status === "sending" || message.status === "failed") return false;

  const msgTime = Date.parse(message.createdAt);
  if (Number.isNaN(msgTime)) return false;

  return conversation.participants.some((p) => {
    if (p.userId === currentUserId || !p.lastReadAt) return false;
    const readTime = Date.parse(p.lastReadAt);
    if (Number.isNaN(readTime)) return false;
    if (readTime > msgTime) return true;
    if (readTime === msgTime && p.lastReadMessageId) {
      return p.lastReadMessageId >= message.id;
    }

    return false;
  });
}
