import type { ChatConversation, ChatMessage } from '@yaad/core/types/chat.js';

import { BadRequestException } from '@nestjs/common';

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_EMAIL_SEARCH_RESULTS = 10;
export const MIN_EMAIL_QUERY_LENGTH = 3;

interface MessageCursor {
  createdAt: string;
  id: string;
}

export interface RawMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  senderEmail: string | null;
  clientMessageId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SendMessageResult {
  message: ChatMessage;
  participantUserIds: string[];
  isDuplicate: boolean;
}

export interface MarkReadResult {
  conversationId: string;
  userId: string;
  lastReadMessageId: string;
  lastReadAt: string;
  participantUserIds: string[];
}

export interface ManageParticipantsResult {
  conversation: ChatConversation;
  participantUserIds: string[];
}

export interface RemoveParticipantResult {
  conversation: ChatConversation | null;
  remainingParticipantUserIds: string[];
  removedUserId: string;
}

export function encodeCursor(createdAt: Date, id: string): string {
  const payload: MessageCursor = {
    createdAt: createdAt.toISOString(),
    id,
  };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as Partial<MessageCursor>;

    if (!parsed.createdAt || !parsed.id) {
      throw new Error('Missing cursor fields');
    }

    const date = new Date(parsed.createdAt);

    if (Number.isNaN(date.getTime())) {
      throw new Error('Invalid cursor timestamp');
    }

    return { createdAt: date, id: parsed.id };
  } catch {
    throw new BadRequestException('Invalid pagination cursor');
  }
}

export function toDisplayName(email: string): string {
  const local = email.split('@')[0];
  return local || email;
}

export function mapMessageRow(row: RawMessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    ...(row.senderEmail ? { senderEmail: row.senderEmail } : {}),
    clientMessageId: row.clientMessageId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status: 'sent',
  };
}

export function buildDirectKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
}
