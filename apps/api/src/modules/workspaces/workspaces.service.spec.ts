import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspacesService } from './workspaces.service.js';

describe('WorkspacesService', () => {
  let service: WorkspacesService;
  let mockDb: any;
  let mockCollabGateway: any;
  let mockJwtService: any;

  beforeEach(() => {
    mockDb = {
      select: vi.fn(),
      from: vi.fn(),
      innerJoin: vi.fn(),
      where: vi.fn(),
      limit: vi.fn(),
      insert: vi.fn(),
      values: vi.fn(),
      onConflictDoUpdate: vi.fn(),
      update: vi.fn(),
      set: vi.fn(),
      delete: vi.fn(),
    };

    mockCollabGateway = {
      notifyMemberRoleUpdated: vi.fn(),
      notifyMemberRemoved: vi.fn(),
    };

    mockJwtService = {
      signAsync: vi.fn().mockResolvedValue('signed_invite_token'),
      verifyAsync: vi.fn().mockResolvedValue({
        type: 'workspace-invite',
        workspaceId: 'ws_1',
        role: 'member',
      }),
    };

    service = new WorkspacesService(mockDb, mockCollabGateway, mockJwtService);
  });

  describe('getMembers', () => {
    it('returns list of members for workspace', async () => {
      const mockRows = [
        {
          id: 'mem_1',
          userId: 'user_1',
          email: 'alice@yaad.app',
          role: 'owner',
          createdAt: new Date(),
        },
      ];

      mockDb.select.mockReturnValue(mockDb);
      mockDb.from.mockReturnValue(mockDb);
      mockDb.innerJoin.mockReturnValue(mockDb);
      mockDb.where.mockResolvedValue(mockRows);

      const result = await service.getMembers('ws_1');
      expect(result).toEqual(mockRows);
    });
  });

  describe('addMember', () => {
    it('throws ForbiddenException if caller is not the workspace owner', async () => {
      // Caller role check returns non-owner
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'other_owner' }]);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ role: 'viewer' }]);

      await expect(
        service.addMember(
          'ws_1',
          { email: 'unknown@test.com', role: 'member' },
          'user_viewer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFoundException if invited user email does not exist', async () => {
      // 0. Caller check: caller is owner
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'user_1' }]);

      // 1. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([]);

      await expect(
        service.addMember(
          'ws_1',
          { email: 'unknown@test.com', role: 'member' },
          'user_1',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('adds member when target user exists and caller is owner', async () => {
      // 0. Caller check: caller is owner
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'user_1' }]);

      // 1. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_2', email: 'bob@test.com' },
      ]);

      // 2. Existing check
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([]);

      // 3. Insert
      mockDb.insert.mockReturnValue(mockDb);
      mockDb.values.mockResolvedValue({});

      const result = await service.addMember(
        'ws_1',
        { email: 'bob@test.com', role: 'member' },
        'user_1',
      );

      expect(result.userId).toBe('user_2');
      expect(result.email).toBe('bob@test.com');
      expect(result.role).toBe('member');
    });

    it('updates role and notifies CollabGateway when user is already a member', async () => {
      // 0. Caller check: caller is owner
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'user_1' }]);

      // 1. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_2', email: 'bob@test.com' },
      ]);

      // 2. Existing check
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ id: 'mem_existing' }]);

      // 3. Update
      mockDb.update.mockReturnValue(mockDb);
      mockDb.set.mockReturnValue(mockDb);
      mockDb.where.mockResolvedValue({});

      const result = await service.addMember(
        'ws_1',
        { email: 'bob@test.com', role: 'viewer' },
        'user_1',
      );

      expect(result.role).toBe('viewer');
      expect(mockCollabGateway.notifyMemberRoleUpdated).toHaveBeenCalledWith(
        'ws_1',
        'user_2',
        'viewer',
      );
    });

    it('throws ForbiddenException when trying to downgrade the workspace owner', async () => {
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'user_1' }]);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_1', email: 'owner@test.com' },
      ]);

      await expect(
        service.addMember(
          'ws_1',
          { email: 'owner@test.com', role: 'viewer' },
          'user_1',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createInvite', () => {
    it('allows workspace owner to create a signed invite token', async () => {
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ id: 'ws_1', ownerId: 'user_1' }]);

      const result = await service.createInvite('ws_1', 'user_1', 'viewer');

      expect(result.inviteToken).toBe('signed_invite_token');
      expect(result.role).toBe('viewer');
      expect(mockJwtService.signAsync).toHaveBeenCalledWith(
        {
          type: 'workspace-invite',
          workspaceId: 'ws_1',
          role: 'viewer',
        },
        { expiresIn: '7d' },
      );
    });

    it('throws ForbiddenException when non-owner tries to create an invite', async () => {
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'ws_1', ownerId: 'other_owner' },
      ]);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ role: 'member' }]);

      await expect(
        service.createInvite('ws_1', 'user_member', 'member'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('removeMember', () => {
    it('throws ForbiddenException if target user is the workspace owner', async () => {
      mockDb.select.mockReturnValue(mockDb);
      mockDb.from.mockReturnValue(mockDb);
      mockDb.where.mockReturnValue(mockDb);
      mockDb.limit.mockResolvedValue([{ ownerId: 'user_owner' }]);

      await expect(
        service.removeMember('ws_1', 'user_owner', 'user_owner'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws ForbiddenException if non-owner caller tries to remove another member', async () => {
      // 1. Workspace owner lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'real_owner' }]);

      // 2. Caller role lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ role: 'member' }]);

      await expect(
        service.removeMember('ws_1', 'user_target', 'user_member'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deletes membership for non-owner members and notifies CollabGateway', async () => {
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([{ ownerId: 'user_owner' }]);

      mockDb.delete.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce({});

      await service.removeMember('ws_1', 'user_member', 'user_owner');
      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockCollabGateway.notifyMemberRemoved).toHaveBeenCalledWith(
        'ws_1',
        'user_member',
      );
    });
  });

  describe('joinWorkspace', () => {
    it('throws NotFoundException if workspace does not exist', async () => {
      mockDb.select.mockReturnValue(mockDb);
      mockDb.from.mockReturnValue(mockDb);
      mockDb.where.mockReturnValue(mockDb);
      mockDb.limit.mockResolvedValue([]);

      await expect(
        service.joinWorkspace('ws_nonexistent', 'user_1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns existing membership if user is already a member', async () => {
      // 1. Workspace lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'ws_1', name: 'My Team', ownerId: 'user_owner' },
      ]);

      // 2. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_1', email: 'user@test.com' },
      ]);

      // 3. Existing check
      const createdAt = new Date();
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'mem_1', role: 'member', createdAt },
      ]);

      const result = await service.joinWorkspace('ws_1', 'user_1');
      expect(result.id).toBe('mem_1');
      expect(result.role).toBe('member');
      expect(result.workspaceName).toBe('My Team');
    });

    it('throws ForbiddenException if non-member tries to join without an invite token', async () => {
      // 1. Workspace lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'ws_1', name: 'Private WS', ownerId: 'user_owner' },
      ]);

      // 2. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_stranger', email: 'stranger@test.com' },
      ]);

      // 3. Existing check
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([]);

      await expect(
        service.joinWorkspace('ws_1', 'user_stranger'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws ForbiddenException if invite token is for a different workspace', async () => {
      mockJwtService.verifyAsync.mockResolvedValueOnce({
        type: 'workspace-invite',
        workspaceId: 'ws_other',
        role: 'member',
      });

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'ws_1', name: 'Private WS', ownerId: 'user_owner' },
      ]);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_stranger', email: 'stranger@test.com' },
      ]);

      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([]);

      await expect(
        service.joinWorkspace('ws_1', 'user_stranger', 'wrong_ws_token'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('creates membership with invite role when joining with a valid invite token', async () => {
      // 1. Workspace lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'ws_1', name: 'New Collab', ownerId: 'user_owner' },
      ]);

      // 2. User lookup
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([
        { id: 'user_2', email: 'newbie@test.com' },
      ]);

      // 3. Existing check
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockReturnValueOnce(mockDb);
      mockDb.limit.mockResolvedValueOnce([]);

      // 4. Insert
      mockDb.insert.mockReturnValue(mockDb);
      mockDb.values.mockResolvedValue({});

      const result = await service.joinWorkspace(
        'ws_1',
        'user_2',
        'signed_invite_token',
      );
      expect(result.userId).toBe('user_2');
      expect(result.email).toBe('newbie@test.com');
      expect(result.role).toBe('member');
      expect(result.workspaceName).toBe('New Collab');
    });
  });

  describe('getUserWorkspaces', () => {
    it('returns owned and member workspaces with createdAt and updatedAt timestamps', async () => {
      const ownedCreatedAt = new Date('2026-01-01T00:00:00.000Z');
      const ownedUpdatedAt = new Date('2026-01-02T00:00:00.000Z');
      const memberCreatedAt = new Date('2026-02-01T00:00:00.000Z');
      const memberUpdatedAt = new Date('2026-02-02T00:00:00.000Z');

      // 1. Owned workspaces query
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce([
        {
          id: 'ws_owned',
          name: 'Owned WS',
          createdAt: ownedCreatedAt,
          updatedAt: ownedUpdatedAt,
        },
      ]);

      // 2. Member workspaces query (includes duplicate of ws_owned + ws_shared)
      mockDb.select.mockReturnValueOnce(mockDb);
      mockDb.from.mockReturnValueOnce(mockDb);
      mockDb.innerJoin.mockReturnValueOnce(mockDb);
      mockDb.where.mockResolvedValueOnce([
        {
          id: 'ws_owned',
          name: 'Owned WS',
          role: 'member',
          createdAt: ownedCreatedAt,
          updatedAt: ownedUpdatedAt,
        },
        {
          id: 'ws_shared',
          name: 'Shared WS',
          role: 'viewer',
          createdAt: memberCreatedAt,
          updatedAt: memberUpdatedAt,
        },
      ]);

      const result = await service.getUserWorkspaces('user_1');

      expect(result).toEqual([
        {
          id: 'ws_owned',
          name: 'Owned WS',
          role: 'owner',
          createdAt: ownedCreatedAt,
          updatedAt: ownedUpdatedAt,
        },
        {
          id: 'ws_shared',
          name: 'Shared WS',
          role: 'viewer',
          createdAt: memberCreatedAt,
          updatedAt: memberUpdatedAt,
        },
      ]);
    });
  });
});
