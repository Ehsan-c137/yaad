import type {
  ChatContact,
  ChatConversation,
  ChatConversationType,
  ChatMessage,
  ChatParticipant,
  ChatParticipantRole,
  PaginatedMessagesResponse,
} from '@yaad/core/types/chat.js';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { Database } from '../../database/database.module.js';
import type { CreateConversationDto } from './dto/chat.dto.js';

import {
  conversationParticipants,
  conversations,
  messages,
  users,
  workspaceMembers,
  workspaces,
} from '../../database/schema.js';

const MAX_MESSAGE_LENGTH = 4000;
const MAX_EMAIL_SEARCH_RESULTS = 10;
const MIN_EMAIL_QUERY_LENGTH = 3;

interface MessageCursor {
  createdAt: string;
  id: string;
}

interface RawMessageRow {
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

@Injectable()
export class ChatService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  private encodeCursor(createdAt: Date, id: string): string {
    const payload: MessageCursor = {
      createdAt: createdAt.toISOString(),
      id,
    };
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  }

  private decodeCursor(cursor: string): { createdAt: Date; id: string } {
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

  private toDisplayName(email: string): string {
    const local = email.split('@')[0];
    return local || email;
  }

  private mapMessageRow(row: RawMessageRow): ChatMessage {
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

  private buildDirectKey(userA: string, userB: string): string {
    return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
  }

  private async assertParticipant(
    conversationId: string,
    userId: string,
  ): Promise<typeof conversationParticipants.$inferSelect> {
    const rows = await this.db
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

  private async getWorkspaceUserIds(workspaceId: string): Promise<Set<string>> {
    const wsRows = await this.db
      .select({ ownerId: workspaces.ownerId, isDeleted: workspaces.isDeleted })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    const ws = wsRows.at(0);

    if (!ws || ws.isDeleted) {
      throw new NotFoundException(`Workspace ${workspaceId} not found`);
    }

    const members = await this.db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspaceId));

    const ids = new Set<string>([ws.ownerId]);

    for (const m of members) {
      ids.add(m.userId);
    }

    return ids;
  }

  /**
   * Lists workspace collaborators for the current user and optionally searches
   * signed-up users by email when query length >= 3.
   */
  async getContacts(userId: string, query?: string): Promise<ChatContact[]> {
    const [ownedRows, memberRows] = await Promise.all([
      this.db
        .select({ id: workspaces.id, name: workspaces.name })
        .from(workspaces)
        .where(
          and(eq(workspaces.ownerId, userId), eq(workspaces.isDeleted, false)),
        ),
      this.db
        .select({ id: workspaces.id, name: workspaces.name })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
        .where(
          and(
            eq(workspaceMembers.userId, userId),
            eq(workspaces.isDeleted, false),
          ),
        ),
    ]);

    const workspaceNameById = new Map<string, string>();

    for (const row of [...ownedRows, ...memberRows]) {
      workspaceNameById.set(row.id, row.name);
    }

    const contactsMap = new Map<string, ChatContact>();
    const workspaceIds = Array.from(workspaceNameById.keys());

    if (workspaceIds.length > 0) {
      const [collabMembers, collabOwners] = await Promise.all([
        this.db
          .select({
            userId: users.id,
            email: users.email,
            workspaceId: workspaceMembers.workspaceId,
          })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(
            and(
              inArray(workspaceMembers.workspaceId, workspaceIds),
              ne(users.id, userId),
            ),
          ),
        this.db
          .select({
            userId: users.id,
            email: users.email,
            workspaceId: workspaces.id,
          })
          .from(workspaces)
          .innerJoin(users, eq(users.id, workspaces.ownerId))
          .where(
            and(inArray(workspaces.id, workspaceIds), ne(users.id, userId)),
          ),
      ]);

      for (const row of [...collabMembers, ...collabOwners]) {
        const wsName = workspaceNameById.get(row.workspaceId);
        const existing = contactsMap.get(row.userId);

        if (existing) {
          if (wsName && !existing.workspaceNames.includes(wsName)) {
            existing.workspaceNames.push(wsName);
          }
        } else {
          contactsMap.set(row.userId, {
            userId: row.userId,
            email: row.email,
            displayName: this.toDisplayName(row.email),
            isCollaborator: true,
            workspaceNames: wsName ? [wsName] : [],
          });
        }
      }
    }

    const trimmed = query?.trim().toLowerCase() ?? '';
    let result = Array.from(contactsMap.values());

    if (trimmed) {
      result = result.filter(
        (c) =>
          c.email.toLowerCase().includes(trimmed) ||
          c.displayName.toLowerCase().includes(trimmed),
      );

      if (trimmed.length >= MIN_EMAIL_QUERY_LENGTH) {
        const matchedUsers = await this.db
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(and(ilike(users.email, `%${trimmed}%`), ne(users.id, userId)))
          .limit(MAX_EMAIL_SEARCH_RESULTS);

        for (const u of matchedUsers) {
          if (!contactsMap.has(u.id)) {
            result.push({
              userId: u.id,
              email: u.email,
              displayName: this.toDisplayName(u.email),
              isCollaborator: false,
              workspaceNames: [],
            });
          }
        }
      }
    }

    return result.sort((a, b) => {
      if (a.isCollaborator !== b.isCollaborator) {
        return a.isCollaborator ? -1 : 1;
      }

      return a.email.localeCompare(b.email);
    });
  }

  /**
   * Lists all conversations the authenticated user participates in, hydrated with
   * participants, last message preview, and unread count.
   */
  async listConversations(userId: string): Promise<ChatConversation[]> {
    const memberships = await this.db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, userId));

    if (memberships.length === 0) {
      return [];
    }

    const convIds = memberships.map((m) => m.conversationId);
    const convRows = await this.db
      .select()
      .from(conversations)
      .where(inArray(conversations.id, convIds))
      .orderBy(
        desc(
          sql`COALESCE(${conversations.lastMessageAt}, ${conversations.createdAt})`,
        ),
      );

    return this.hydrateConversations(convRows, userId);
  }

  /**
   * Returns a single hydrated conversation for the given participant.
   */
  async getConversationForUser(
    conversationId: string,
    userId: string,
  ): Promise<ChatConversation> {
    await this.assertParticipant(conversationId, userId);

    const convRows = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    const conv = convRows.at(0);

    if (!conv) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    const hydrated = await this.hydrateConversations([conv], userId);
    const first = hydrated.at(0);

    if (!first) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    return first;
  }

  /**
   * Hydrates conversations in a constant number of batched queries (participants,
   * latest messages via DISTINCT ON, and grouped unread counts) to avoid N+1 queries.
   */
  private async hydrateConversations(
    convRows: (typeof conversations.$inferSelect)[],
    viewerUserId: string,
  ): Promise<ChatConversation[]> {
    if (convRows.length === 0) return [];
    const convIds = convRows.map((c) => c.id);

    const [participantRows, latestRows, unreadRows] = await Promise.all([
      this.db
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
      this.db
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
      this.db
        .select({
          conversationId: messages.conversationId,
          count: sql<number>`count(*)::int`,
        })
        .from(messages)
        .innerJoin(
          conversationParticipants,
          and(
            eq(
              conversationParticipants.conversationId,
              messages.conversationId,
            ),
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
      latestByConv.set(row.conversationId, this.mapMessageRow(row));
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
      lastMessageAt: conv.lastMessageAt
        ? conv.lastMessageAt.toISOString()
        : null,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
      participants: participantsByConv.get(conv.id) ?? [],
      lastMessage: latestByConv.get(conv.id) ?? null,
      unreadCount: unreadByConv.get(conv.id) ?? 0,
    }));
  }

  /**
   * Finds or creates a 1:1 direct message conversation between userId and targetUserId.
   */
  async getOrCreateDirectConversation(
    userId: string,
    targetUserId: string,
  ): Promise<{ conversation: ChatConversation; created: boolean }> {
    if (userId === targetUserId) {
      throw new BadRequestException(
        'Cannot create a direct conversation with yourself',
      );
    }

    const targetRows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (targetRows.length === 0) {
      throw new NotFoundException('Target user not found');
    }

    const directKey = this.buildDirectKey(userId, targetUserId);
    const existingRows = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.directKey, directKey))
      .limit(1);

    const existing = existingRows.at(0);

    if (existing) {
      const [hydrated] = await this.hydrateConversations([existing], userId);
      return { conversation: hydrated, created: false };
    }

    const convId = `conv_${randomUUID()}`;
    const now = new Date();
    let created = false;

    await this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(conversations)
        .values({
          id: convId,
          type: 'direct',
          directKey,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: conversations.directKey })
        .returning({ id: conversations.id });

      if (inserted.length > 0) {
        created = true;
        await tx.insert(conversationParticipants).values([
          {
            id: `cpart_${randomUUID()}`,
            conversationId: convId,
            userId,
            role: 'owner',
            joinedAt: now,
          },
          {
            id: `cpart_${randomUUID()}`,
            conversationId: convId,
            userId: targetUserId,
            role: 'member',
            joinedAt: now,
          },
        ]);
      }
    });

    const resolvedRows = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.directKey, directKey))
      .limit(1);

    const resolved = resolvedRows.at(0);

    if (!resolved) {
      throw new NotFoundException('Failed to resolve direct conversation');
    }

    const [hydrated] = await this.hydrateConversations([resolved], userId);
    return { conversation: hydrated, created };
  }

  /**
   * Creates a group or workspace channel conversation and adds all participants.
   */
  async createConversation(
    userId: string,
    dto: CreateConversationDto,
  ): Promise<ChatConversation> {
    const title = dto.title.trim();

    if (!title) {
      throw new BadRequestException('Conversation title is required');
    }

    let participantIds = new Set<string>([userId, ...dto.memberIds]);

    if (dto.type === 'workspace') {
      if (!dto.workspaceId) {
        throw new BadRequestException(
          'workspaceId is required for workspace channels',
        );
      }

      const wsUserIds = await this.getWorkspaceUserIds(dto.workspaceId);

      if (!wsUserIds.has(userId)) {
        throw new ForbiddenException('You are not a member of this workspace');
      }

      if (dto.memberIds.length === 0) {
        participantIds = wsUserIds;
      } else {
        for (const memberId of participantIds) {
          if (!wsUserIds.has(memberId)) {
            throw new BadRequestException(
              `User ${memberId} is not a member of workspace ${dto.workspaceId}`,
            );
          }
        }
      }
    } else {
      const requestedIds = Array.from(participantIds);

      if (requestedIds.length < 2) {
        throw new BadRequestException(
          'Group conversations require at least 2 participants',
        );
      }

      const existingUsers = await this.db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, requestedIds));

      if (existingUsers.length !== requestedIds.length) {
        throw new BadRequestException('One or more memberIds do not exist');
      }
    }

    const convId = `conv_${randomUUID()}`;
    const now = new Date();

    await this.db.transaction(async (tx) => {
      await tx.insert(conversations).values({
        id: convId,
        type: dto.type,
        workspaceId:
          dto.type === 'workspace' ? (dto.workspaceId ?? null) : null,
        title,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(conversationParticipants).values(
        Array.from(participantIds).map((pid) => ({
          id: `cpart_${randomUUID()}`,
          conversationId: convId,
          userId: pid,
          role: pid === userId ? 'owner' : 'member',
          joinedAt: now,
        })),
      );
    });

    return this.getConversationForUser(convId, userId);
  }

  /**
   * Retrieves keyset-paginated messages for a conversation in chronological order.
   */
  async getMessages(
    userId: string,
    conversationId: string,
    options: { cursor?: string; limit?: number } = {},
  ): Promise<PaginatedMessagesResponse> {
    const { cursor, limit = 50 } = options;
    await this.assertParticipant(conversationId, userId);

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const conditions = [eq(messages.conversationId, conversationId)];

    if (cursor) {
      const decoded = this.decodeCursor(cursor);
      const cursorFilter = or(
        lt(messages.createdAt, decoded.createdAt),
        and(
          eq(messages.createdAt, decoded.createdAt),
          lt(messages.id, decoded.id),
        ),
      );

      if (cursorFilter) {
        conditions.push(cursorFilter);
      }
    }

    const rows = await this.db
      .select({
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
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(safeLimit + 1);

    const hasMore = rows.length > safeLimit;
    const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;
    const oldestRow = pageRows.at(-1);
    const nextCursor =
      hasMore && oldestRow
        ? this.encodeCursor(oldestRow.createdAt, oldestRow.id)
        : null;

    return {
      messages: pageRows.reverse().map((row) => this.mapMessageRow(row)),
      nextCursor,
      hasMore,
    };
  }

  /**
   * Persists a message idempotently (deduplicated by senderId + clientMessageId),
   * updates conversation timestamps and sender's read cursor, and returns participant IDs.
   */
  async sendMessage(params: {
    senderId: string;
    conversationId: string;
    clientMessageId: string;
    rawBody: string;
  }): Promise<SendMessageResult> {
    const { senderId, conversationId, clientMessageId, rawBody } = params;
    const body = rawBody.trim();

    if (!body) {
      throw new BadRequestException('Message body cannot be empty');
    }

    if (body.length > MAX_MESSAGE_LENGTH) {
      throw new BadRequestException(
        `Message body exceeds ${MAX_MESSAGE_LENGTH} characters`,
      );
    }

    if (!clientMessageId || clientMessageId.length > 128) {
      throw new BadRequestException('Valid clientMessageId is required');
    }

    await this.assertParticipant(conversationId, senderId);

    const messageId = `msg_${randomUUID()}`;
    const now = new Date();
    let isDuplicate = false;

    const saved = await this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(messages)
        .values({
          id: messageId,
          conversationId,
          senderId,
          clientMessageId,
          body,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [messages.senderId, messages.clientMessageId],
        })
        .returning({ id: messages.id });

      let resolvedId = messageId;

      if (inserted.length === 0) {
        isDuplicate = true;
        const existingRows = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(
            and(
              eq(messages.senderId, senderId),
              eq(messages.clientMessageId, clientMessageId),
            ),
          )
          .limit(1);

        const existing = existingRows.at(0);

        if (!existing) {
          throw new NotFoundException('Failed to resolve duplicate message');
        }

        resolvedId = existing.id;
      } else {
        await tx
          .update(conversations)
          .set({ lastMessageAt: now, updatedAt: now })
          .where(eq(conversations.id, conversationId));

        await tx
          .update(conversationParticipants)
          .set({ lastReadMessageId: resolvedId, lastReadAt: now })
          .where(
            and(
              eq(conversationParticipants.conversationId, conversationId),
              eq(conversationParticipants.userId, senderId),
            ),
          );
      }

      const messageRows = await tx
        .select({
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
        .where(eq(messages.id, resolvedId))
        .limit(1);

      const messageRow = messageRows.at(0);

      if (!messageRow) {
        throw new NotFoundException('Failed to load persisted message');
      }

      return messageRow;
    });

    const participantUserIds = await this.getParticipantUserIds(conversationId);

    return {
      message: this.mapMessageRow(saved),
      participantUserIds,
      isDuplicate,
    };
  }

  /**
   * Advances the user's read cursor for the specified conversation.
   */
  async markRead(
    userId: string,
    conversationId: string,
    lastReadMessageId: string,
  ): Promise<MarkReadResult> {
    const participant = await this.assertParticipant(conversationId, userId);

    const targetRows = await this.db
      .select({ id: messages.id, createdAt: messages.createdAt })
      .from(messages)
      .where(
        and(
          eq(messages.id, lastReadMessageId),
          eq(messages.conversationId, conversationId),
        ),
      )
      .limit(1);

    const targetMsg = targetRows.at(0);

    if (!targetMsg) {
      throw new NotFoundException(
        `Message ${lastReadMessageId} not found in conversation`,
      );
    }

    const shouldAdvance =
      !participant.lastReadAt ||
      targetMsg.createdAt > participant.lastReadAt ||
      (targetMsg.createdAt.getTime() === participant.lastReadAt.getTime() &&
        (!participant.lastReadMessageId ||
          targetMsg.id > participant.lastReadMessageId));

    const effectiveReadAt = shouldAdvance
      ? targetMsg.createdAt
      : participant.lastReadAt!;
    const effectiveMsgId = shouldAdvance
      ? targetMsg.id
      : (participant.lastReadMessageId ?? targetMsg.id);

    if (shouldAdvance) {
      await this.db
        .update(conversationParticipants)
        .set({
          lastReadMessageId: effectiveMsgId,
          lastReadAt: effectiveReadAt,
        })
        .where(eq(conversationParticipants.id, participant.id));
    }

    const participantUserIds = await this.getParticipantUserIds(conversationId);

    return {
      conversationId,
      userId,
      lastReadMessageId: effectiveMsgId,
      lastReadAt: effectiveReadAt.toISOString(),
      participantUserIds,
    };
  }

  async getParticipantUserIds(conversationId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: conversationParticipants.userId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    return rows.map((r) => r.userId);
  }
}
