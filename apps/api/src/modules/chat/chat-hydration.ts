import type {
  ChatConversation,
  ChatConversationType,
  ChatMessage,
  ChatParticipant,
  ChatParticipantRole,
} from '@yaad/core/types/chat.js';

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';

import type { Database } from '../../database/database.module.js';

import {
  conversationParticipants,
  conversations,
  messages,
  users,
} from '../../database/schema.js';
import { mapMessageRow } from './chat-utils.js';

export async function assertParticipant(
  db: Database,
  conversationId: string,
  userId: string,
): Promise<typeof conversationParticipants.$inferSelect> {
  const rows = await db
    .select()
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.conversationId, conversationId),
        eq(conversationParticipants.userId, userId),
      ),
    )
    .limit(1);

  const participant = rows.at(0);

  if (!participant) {
    throw new ForbiddenException(
      'You are not a participant of this conversation',
    );
  }

  return participant;
}

export async function getConversationRowOrThrow(
  db: Database,
  conversationId: string,
): Promise<typeof conversations.$inferSelect> {
  const rows = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  const conv = rows.at(0);

  if (!conv) {
    throw new NotFoundException(`Conversation ${conversationId} not found`);
  }

  return conv;
}

export async function getParticipantUserIds(
  db: Database,
  conversationId: string,
): Promise<string[]> {
  const rows = await db
    .select({ userId: conversationParticipants.userId })
    .from(conversationParticipants)
    .where(eq(conversationParticipants.conversationId, conversationId));
  return rows.map((r) => r.userId);
}

export async function hydrateConversations(
  db: Database,
  convRows: (typeof conversations.$inferSelect)[],
  viewerUserId: string,
): Promise<ChatConversation[]> {
  if (convRows.length === 0) return [];
  const convIds = convRows.map((c) => c.id);

  const [participantRows, latestRows, unreadRows] = await Promise.all([
    db
      .select({
        conversationId: conversationParticipants.conversationId,
        userId: conversationParticipants.userId,
        email: users.email,
        role: conversationParticipants.role,
        lastReadMessageId: conversationParticipants.lastReadMessageId,
        lastReadAt: conversationParticipants.lastReadAt,
        joinedAt: conversationParticipants.joinedAt,
      })
      .from(conversationParticipants)
      .innerJoin(users, eq(users.id, conversationParticipants.userId))
      .where(inArray(conversationParticipants.conversationId, convIds)),
    db
      .selectDistinctOn([messages.conversationId], {
        id: messages.id,
        conversationId: messages.conversationId,
        senderId: messages.senderId,
        senderEmail: users.email,
        clientMessageId: messages.clientMessageId,
        body: messages.body,
        createdAt: messages.createdAt,
        updatedAt: messages.updatedAt,
      })
      .from(messages)
      .innerJoin(users, eq(users.id, messages.senderId))
      .where(inArray(messages.conversationId, convIds))
      .orderBy(
        asc(messages.conversationId),
        desc(messages.createdAt),
        desc(messages.id),
      ),
    db
      .select({
        conversationId: messages.conversationId,
        count: sql<number>`count(*)::int`,
      })
      .from(messages)
      .innerJoin(
        conversationParticipants,
        and(
          eq(conversationParticipants.conversationId, messages.conversationId),
          eq(conversationParticipants.userId, viewerUserId),
        ),
      )
      .where(
        and(
          inArray(messages.conversationId, convIds),
          ne(messages.senderId, viewerUserId),
          or(
            isNull(conversationParticipants.lastReadAt),
            gt(messages.createdAt, conversationParticipants.lastReadAt),
            and(
              eq(messages.createdAt, conversationParticipants.lastReadAt),
              isNotNull(conversationParticipants.lastReadMessageId),
              gt(messages.id, conversationParticipants.lastReadMessageId),
            ),
          ),
        ),
      )
      .groupBy(messages.conversationId),
  ]);

  const participantsByConv = new Map<string, ChatParticipant[]>();

  for (const p of participantRows) {
    const list = participantsByConv.get(p.conversationId) ?? [];
    list.push({
      userId: p.userId,
      email: p.email,
      role: p.role as ChatParticipantRole,
      lastReadMessageId: p.lastReadMessageId,
      lastReadAt: p.lastReadAt ? p.lastReadAt.toISOString() : null,
      joinedAt: p.joinedAt.toISOString(),
    });
    participantsByConv.set(p.conversationId, list);
  }

  const latestByConv = new Map<string, ChatMessage>();

  for (const row of latestRows) {
    latestByConv.set(row.conversationId, mapMessageRow(row));
  }

  const unreadByConv = new Map<string, number>();

  for (const row of unreadRows) {
    unreadByConv.set(row.conversationId, row.count);
  }

  return convRows.map((conv) => ({
    id: conv.id,
    type: conv.type as ChatConversationType,
    workspaceId: conv.workspaceId,
    title: conv.title,
    lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
    participants: participantsByConv.get(conv.id) ?? [],
    lastMessage: latestByConv.get(conv.id) ?? null,
    unreadCount: unreadByConv.get(conv.id) ?? 0,
  }));
}

export async function loadHydratedConversationForUser(
  db: Database,
  conversationId: string,
  userId: string,
): Promise<ChatConversation> {
  await assertParticipant(db, conversationId, userId);

  const conv = await getConversationRowOrThrow(db, conversationId);
  const hydrated = await hydrateConversations(db, [conv], userId);
  const first = hydrated.at(0);

  if (!first) {
    throw new NotFoundException(`Conversation ${conversationId} not found`);
  }

  return first;
}
