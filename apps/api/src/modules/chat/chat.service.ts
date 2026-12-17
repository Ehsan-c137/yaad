import type {
  ChatContact,
  ChatConversation,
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
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { Database } from '../../database/database.module.js';
import type {
  ManageParticipantsResult,
  MarkReadResult,
  RemoveParticipantResult,
  SendMessageResult,
} from './chat-utils.js';
import type { CreateConversationDto } from './dto/chat.dto.js';

import {
  conversationParticipants,
  conversations,
  messages,
  users,
} from '../../database/schema.js';
import { getWorkspaceUserIds, queryChatContacts } from './chat-contacts.js';
import {
  assertParticipant,
  getParticipantUserIds as fetchParticipantUserIds,
  hydrateConversations,
  loadHydratedConversationForUser,
} from './chat-hydration.js';
import {
  addGroupParticipant,
  removeGroupParticipant,
  updateGroupParticipantRole,
} from './chat-participants.js';
import {
  buildDirectKey,
  decodeCursor,
  encodeCursor,
  mapMessageRow,
  MAX_MESSAGE_LENGTH,
} from './chat-utils.js';

export type {
  ManageParticipantsResult,
  MarkReadResult,
  RemoveParticipantResult,
  SendMessageResult,
};

@Injectable()
export class ChatService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /**
   * Lists workspace collaborators for the current user and optionally searches
   * signed-up users by email when query length >= 3.
   */
  async getContacts(userId: string, query?: string): Promise<ChatContact[]> {
    return queryChatContacts(this.db, userId, query);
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

    return hydrateConversations(this.db, convRows, userId);
  }

  /**
   * Returns a single hydrated conversation for the given participant.
   */
  async getConversationForUser(
    conversationId: string,
    userId: string,
  ): Promise<ChatConversation> {
    return loadHydratedConversationForUser(this.db, conversationId, userId);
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

    const directKey = buildDirectKey(userId, targetUserId);
    const existingRows = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.directKey, directKey))
      .limit(1);

    const existing = existingRows.at(0);

    if (existing) {
      const [hydrated] = await hydrateConversations(
        this.db,
        [existing],
        userId,
      );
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

    const [hydrated] = await hydrateConversations(this.db, [resolved], userId);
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

      const wsUserIds = await getWorkspaceUserIds(this.db, dto.workspaceId);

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
    await assertParticipant(this.db, conversationId, userId);

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const conditions = [eq(messages.conversationId, conversationId)];

    if (cursor) {
      const decoded = decodeCursor(cursor);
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
        ? encodeCursor(oldestRow.createdAt, oldestRow.id)
        : null;

    return {
      messages: pageRows.reverse().map((row) => mapMessageRow(row)),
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

    await assertParticipant(this.db, conversationId, senderId);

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
      message: mapMessageRow(saved),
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
    const participant = await assertParticipant(
      this.db,
      conversationId,
      userId,
    );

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
    return fetchParticipantUserIds(this.db, conversationId);
  }

  /**
   * Adds a new member to a group or workspace channel conversation.
   */
  async addParticipant(params: {
    callerId: string;
    conversationId: string;
    targetUserId: string;
    requestedRole?: ChatParticipantRole;
  }): Promise<ManageParticipantsResult> {
    return addGroupParticipant(this.db, params);
  }

  /**
   * Kicks a member from a group/workspace conversation, or allows a member to leave.
   */
  async removeParticipant(
    callerId: string,
    conversationId: string,
    targetUserId: string,
  ): Promise<RemoveParticipantResult> {
    return removeGroupParticipant(this.db, {
      callerId,
      conversationId,
      targetUserId,
    });
  }

  /**
   * Updates a participant's role in a group or workspace channel conversation.
   */
  async updateParticipantRole(params: {
    callerId: string;
    conversationId: string;
    targetUserId: string;
    newRole: ChatParticipantRole;
  }): Promise<ManageParticipantsResult> {
    return updateGroupParticipantRole(this.db, params);
  }
}
