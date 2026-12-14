import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatService } from './chat.service.js';

function createChainMock(resolvedValue: unknown = []) {
  const promise = Promise.resolve(resolvedValue);
  const chain: any = Object.assign(promise, {
    from: vi.fn(() => chain),
    innerJoin: vi.fn(() => chain),
    where: vi.fn(() => chain),
    orderBy: vi.fn(() => chain),
    groupBy: vi.fn(() => chain),
    limit: vi.fn(() => Promise.resolve(resolvedValue)),
    values: vi.fn(() => chain),
    onConflictDoNothing: vi.fn(() => chain),
    returning: vi.fn(() => Promise.resolve(resolvedValue)),
    set: vi.fn(() => chain),
  });
  return chain;
}

describe('ChatService', () => {
  let service: ChatService;
  let mockDb: any;

  beforeEach(() => {
    mockDb = {
      select: vi.fn(),
      selectDistinctOn: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      transaction: vi.fn(),
    };
    service = new ChatService(mockDb);
  });

  it('rejects creating a direct conversation with yourself', async () => {
    await expect(
      service.getOrCreateDirectConversation('user_1', 'user_1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects empty message body', async () => {
    await expect(
      service.sendMessage({
        senderId: 'user_1',
        conversationId: 'conv_1',
        clientMessageId: 'client_1',
        rawBody: '   ',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects oversized message body', async () => {
    await expect(
      service.sendMessage({
        senderId: 'user_1',
        conversationId: 'conv_1',
        clientMessageId: 'client_1',
        rawBody: 'a'.repeat(4001),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws ForbiddenException when non-participant fetches messages', async () => {
    mockDb.select.mockReturnValueOnce(createChainMock([]));

    await expect(service.getMessages('user_1', 'conv_1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects workspace channel creation without workspaceId', async () => {
    await expect(
      service.createConversation('user_1', {
        type: 'workspace',
        title: 'General',
        memberIds: [],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns idempotent existing message when clientMessageId conflicts', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    // 1. assertParticipant
    mockDb.select.mockReturnValueOnce(
      createChainMock([
        { id: 'cpart_1', conversationId: 'conv_1', userId: 'user_1' },
      ]),
    );

    // 2. transaction
    mockDb.transaction.mockImplementationOnce(
      async (cb: (tx: any) => Promise<any>) => {
        const tx = {
          insert: vi.fn(() => createChainMock([])), // conflict => empty returning
          select: vi
            .fn()
            .mockReturnValueOnce(createChainMock([{ id: 'msg_existing' }]))
            .mockReturnValueOnce(
              createChainMock([
                {
                  id: 'msg_existing',
                  conversationId: 'conv_1',
                  senderId: 'user_1',
                  senderEmail: 'alice@yaad.app',
                  clientMessageId: 'client_dup',
                  body: 'Hello',
                  createdAt: now,
                  updatedAt: now,
                },
              ]),
            ),
          update: vi.fn(() => createChainMock([])),
        };
        return cb(tx);
      },
    );

    // 3. getParticipantUserIds
    mockDb.select.mockReturnValueOnce(
      createChainMock([{ userId: 'user_1' }, { userId: 'user_2' }]),
    );

    const result = await service.sendMessage({
      senderId: 'user_1',
      conversationId: 'conv_1',
      clientMessageId: 'client_dup',
      rawBody: 'Hello',
    });

    expect(result.isDuplicate).toBe(true);
    expect(result.message.id).toBe('msg_existing');
    expect(result.participantUserIds).toEqual(['user_1', 'user_2']);
  });

  it('hydrates conversations using batched queries without N+1 roundtrips', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    mockDb.select
      // 1. memberships
      .mockReturnValueOnce(
        createChainMock([
          { conversationId: 'conv_1' },
          { conversationId: 'conv_2' },
        ]),
      )
      // 2. conversations
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'conv_1',
            type: 'direct',
            workspaceId: null,
            title: null,
            directKey: 'u1:u2',
            createdBy: 'u1',
            lastMessageAt: now,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'conv_2',
            type: 'group',
            workspaceId: null,
            title: 'Design',
            directKey: null,
            createdBy: 'u1',
            lastMessageAt: null,
            createdAt: now,
            updatedAt: now,
          },
        ]),
      )
      // 3. batched participants
      .mockReturnValueOnce(
        createChainMock([
          {
            conversationId: 'conv_1',
            userId: 'u1',
            email: 'a@yaad.app',
            role: 'owner',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
          {
            conversationId: 'conv_1',
            userId: 'u2',
            email: 'b@yaad.app',
            role: 'member',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
        ]),
      )
      // 4. batched unread counts
      .mockReturnValueOnce(
        createChainMock([{ conversationId: 'conv_1', count: 3 }]),
      );

    // batched latest messages (DISTINCT ON)
    mockDb.selectDistinctOn.mockReturnValueOnce(
      createChainMock([
        {
          id: 'msg_last',
          conversationId: 'conv_1',
          senderId: 'u2',
          senderEmail: 'b@yaad.app',
          clientMessageId: 'c_last',
          body: 'Latest message',
          createdAt: now,
          updatedAt: now,
        },
      ]),
    );

    const list = await service.listConversations('u1');

    expect(list).toHaveLength(2);
    expect(list[0].lastMessage?.body).toBe('Latest message');
    expect(list[0].unreadCount).toBe(3);
    expect(list[1].lastMessage).toBeNull();
    expect(list[1].unreadCount).toBe(0);
    // Constant query count (memberships + conversations + participants + unread + distinctOn latest)
    expect(mockDb.select).toHaveBeenCalledTimes(4);
    expect(mockDb.selectDistinctOn).toHaveBeenCalledTimes(1);
  });
});
