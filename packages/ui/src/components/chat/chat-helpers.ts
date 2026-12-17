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

export function isSameCalendarDay(isoA: string, isoB: string): boolean {
  const a = new Date(isoA);
  const b = new Date(isoB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;

  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatDateSeparator(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (today.getTime() - target.getTime()) / 86_400_000,
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    month: "long",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

const AVATAR_PALETTE = [
  "bg-sky-500",
  "bg-violet-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-indigo-500",
] as const;

export function getAvatarColorClass(seed: string): string {
  let hash = 0;

  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1_000_000_007;
  }

  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export interface LinkPreviewMetadata {
  url: string;
  siteName: string;
  title: string;
  description: string;
}

export function extractFirstUrl(text: string): string | null {
  const match = /https?:\/\/[^\s"')<>]+/i.exec(text);
  return match ? match[0] : null;
}

export function getLinkPreviewMetadata(
  url: string,
): LinkPreviewMetadata | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (host.includes("yaad")) {
      return {
        url,
        siteName: "Yaad",
        title: "Yaad — Fast, Private Notes & Connected Ideas",
        description:
          "Fast, private note-taking and visual ideas editor. Work completely offline with zero tracking.",
      };
    }

    return null;
  } catch {
    return null;
  }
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
