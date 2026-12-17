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

  const createChainMockWithDelete = (resolvedValue: unknown = []) => {
    const chain = createChainMock(resolvedValue);
    return chain;
  };

  beforeEach(() => {
    mockDb = {
      select: vi.fn(),
      selectDistinctOn: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(() => createChainMockWithDelete([])),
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

  it('rejects adding members to a direct conversation or by regular members', async () => {
    // 1. assertParticipant -> owner on direct conversation
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_1',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_1', type: 'direct', workspaceId: null }]),
      );

    await expect(
      service.addParticipant({
        callerId: 'u1',
        conversationId: 'conv_1',
        targetUserId: 'u3',
      }),
    ).rejects.toThrow(BadRequestException);

    // 2. assertParticipant -> member on group conversation
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_2',
            conversationId: 'conv_2',
            userId: 'u2',
            role: 'member',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      );

    await expect(
      service.addParticipant({
        callerId: 'u2',
        conversationId: 'conv_2',
        targetUserId: 'u3',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects admins assigning elevated roles when adding members', async () => {
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_2',
            conversationId: 'conv_2',
            userId: 'u2',
            role: 'admin',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      );

    await expect(
      service.addParticipant({
        callerId: 'u2',
        conversationId: 'conv_2',
        targetUserId: 'u3',
        requestedRole: 'admin',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows owner to add a member to a group conversation', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const txInsertValues = vi.fn().mockResolvedValue(undefined);
    const txUpdateWhere = vi.fn().mockResolvedValue(undefined);

    mockDb.select
      // assertParticipant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      // getConversationRowOrThrow
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      // target user exists
      .mockReturnValueOnce(createChainMock([{ id: 'u3' }]))
      // not already participant
      .mockReturnValueOnce(createChainMock([]))
      // getConversationForUser -> assertParticipant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      // getConversationForUser -> conversation
      .mockReturnValueOnce(
        createChainMock([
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
      // hydrateConversations -> participants
      .mockReturnValueOnce(
        createChainMock([
          {
            conversationId: 'conv_2',
            userId: 'u1',
            email: 'a@yaad.app',
            role: 'owner',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
          {
            conversationId: 'conv_2',
            userId: 'u3',
            email: 'c@yaad.app',
            role: 'member',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
        ]),
      )
      // hydrateConversations -> unread
      .mockReturnValueOnce(createChainMock([]));

    mockDb.selectDistinctOn.mockReturnValueOnce(createChainMock([]));
    mockDb.transaction.mockImplementationOnce(
      async (cb: (tx: any) => Promise<void>) => {
        await cb({
          insert: vi.fn(() => ({ values: txInsertValues })),
          update: vi.fn(() => ({
            set: vi.fn(() => ({ where: txUpdateWhere })),
          })),
        });
      },
    );

    const res = await service.addParticipant({
      callerId: 'u1',
      conversationId: 'conv_2',
      targetUserId: 'u3',
      requestedRole: 'member',
    });

    expect(txInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'conv_2',
        userId: 'u3',
        role: 'member',
      }),
    );
    expect(res.participantUserIds).toEqual(['u1', 'u3']);
    expect(res.conversation.participants).toHaveLength(2);
  });

  it('enforces kick permissions and prevents sole owner from leaving while members remain', async () => {
    // Admin cannot kick another admin
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_2',
            conversationId: 'conv_2',
            userId: 'u2',
            role: 'admin',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_3',
            conversationId: 'conv_2',
            userId: 'u3',
            role: 'admin',
          },
        ]),
      );

    await expect(
      service.removeParticipant('u2', 'conv_2', 'u3'),
    ).rejects.toThrow(ForbiddenException);

    // Sole owner cannot leave if other members remain
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([
          { userId: 'u1', role: 'owner' },
          { userId: 'u2', role: 'member' },
        ]),
      );

    await expect(
      service.removeParticipant('u1', 'conv_2', 'u1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows owner to kick a member and updates conversation', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const txDeleteWhere = vi.fn().mockResolvedValue(undefined);
    const txUpdateWhere = vi.fn().mockResolvedValue(undefined);

    mockDb.select
      // assertParticipant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      // getConversationRowOrThrow
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      // target participant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_2',
            conversationId: 'conv_2',
            userId: 'u2',
            role: 'member',
          },
        ]),
      )
      // remainingParticipantUserIds
      .mockReturnValueOnce(createChainMock([{ userId: 'u1' }]))
      // getConversationForUser -> assertParticipant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      // getConversationForUser -> conv
      .mockReturnValueOnce(
        createChainMock([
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
      // hydrate -> participants
      .mockReturnValueOnce(
        createChainMock([
          {
            conversationId: 'conv_2',
            userId: 'u1',
            email: 'a@yaad.app',
            role: 'owner',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
        ]),
      )
      // hydrate -> unread
      .mockReturnValueOnce(createChainMock([]));

    mockDb.selectDistinctOn.mockReturnValueOnce(createChainMock([]));
    mockDb.transaction.mockImplementationOnce(
      async (cb: (tx: any) => Promise<void>) => {
        await cb({
          delete: vi.fn(() => ({ where: txDeleteWhere })),
          update: vi.fn(() => ({
            set: vi.fn(() => ({ where: txUpdateWhere })),
          })),
        });
      },
    );

    const res = await service.removeParticipant('u1', 'conv_2', 'u2');

    expect(txDeleteWhere).toHaveBeenCalledTimes(1);
    expect(res.removedUserId).toBe('u2');
    expect(res.remainingParticipantUserIds).toEqual(['u1']);
    expect(res.conversation?.participants).toHaveLength(1);
  });

  it('allows owner to update participant roles and prevents demoting the sole owner', async () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const txUpdateSet = vi.fn(() => ({
      where: vi.fn().mockResolvedValue(undefined),
    }));

    // 1. Reject demoting sole owner
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(createChainMock([{ id: 'cpart_1' }]));

    await expect(
      service.updateParticipantRole({
        callerId: 'u1',
        conversationId: 'conv_2',
        targetUserId: 'u1',
        newRole: 'admin',
      }),
    ).rejects.toThrow(BadRequestException);

    // 2. Promote member to admin
    mockDb.select
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      .mockReturnValueOnce(
        createChainMock([{ id: 'conv_2', type: 'group', workspaceId: null }]),
      )
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_2',
            conversationId: 'conv_2',
            userId: 'u2',
            role: 'member',
          },
        ]),
      )
      // getConversationForUser -> assertParticipant
      .mockReturnValueOnce(
        createChainMock([
          {
            id: 'cpart_1',
            conversationId: 'conv_2',
            userId: 'u1',
            role: 'owner',
          },
        ]),
      )
      // getConversationForUser -> conv
      .mockReturnValueOnce(
        createChainMock([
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
      // hydrate -> participants
      .mockReturnValueOnce(
        createChainMock([
          {
            conversationId: 'conv_2',
            userId: 'u1',
            email: 'a@yaad.app',
            role: 'owner',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
          {
            conversationId: 'conv_2',
            userId: 'u2',
            email: 'b@yaad.app',
            role: 'admin',
            lastReadMessageId: null,
            lastReadAt: null,
            joinedAt: now,
          },
        ]),
      )
      // hydrate -> unread
      .mockReturnValueOnce(createChainMock([]));

    mockDb.selectDistinctOn.mockReturnValueOnce(createChainMock([]));
    mockDb.transaction.mockImplementationOnce(
      async (cb: (tx: any) => Promise<void>) => {
        await cb({
          update: vi.fn(() => ({ set: txUpdateSet })),
        });
      },
    );

    const updated = await service.updateParticipantRole({
      callerId: 'u1',
      conversationId: 'conv_2',
      targetUserId: 'u2',
      newRole: 'admin',
    });

    expect(txUpdateSet).toHaveBeenCalledWith({ role: 'admin' });
    expect(
      updated.conversation.participants.find((p) => p.userId === 'u2')?.role,
    ).toBe('admin');
  });
});
