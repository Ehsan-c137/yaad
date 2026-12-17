import type {
  ChatConversation,
  ChatParticipantRole,
} from '@yaad/core/types/chat.js';

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { Database } from '../../database/database.module.js';
import type {
  ManageParticipantsResult,
  RemoveParticipantResult,
} from './chat-utils.js';

import {
  conversationParticipants,
  conversations,
  users,
} from '../../database/schema.js';
import { getWorkspaceUserIds } from './chat-contacts.js';
import {
  assertParticipant,
  getConversationRowOrThrow,
  getParticipantUserIds,
  loadHydratedConversationForUser,
} from './chat-hydration.js';

async function assertManageableConversation(
  db: Database,
  params: {
    conversationId: string;
    callerId: string;
    directErrorMessage: string;
  },
) {
  const caller = await assertParticipant(
    db,
    params.conversationId,
    params.callerId,
  );
  const conversation = await getConversationRowOrThrow(
    db,
    params.conversationId,
  );

  if (conversation.type === 'direct') {
    throw new BadRequestException(params.directErrorMessage);
  }

  return { caller, conversation };
}

async function getParticipantRowOrThrow(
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
    throw new NotFoundException('Member not found in this conversation');
  }

  return participant;
}

async function mutateParticipantWithTimestamp(
  db: Database,
  conversationId: string,
  runMutation: (tx: Database, now: Date) => Promise<void>,
): Promise<void> {
  const now = new Date();
  await db.transaction(async (tx) => {
    await runMutation(tx, now);
    await tx
      .update(conversations)
      .set({ updatedAt: now })
      .where(eq(conversations.id, conversationId));
  });
}

function assertCanKickParticipant(
  callerRole: string,
  targetRole: string,
): void {
  if (callerRole === 'member') {
    throw new ForbiddenException(
      'Only group owners or admins can remove members',
    );
  }

  if (callerRole === 'admin' && targetRole !== 'member') {
    throw new ForbiddenException('Admins can only remove regular members');
  }

  if (targetRole === 'owner') {
    throw new ForbiddenException(
      'Cannot remove a group owner; demote them first',
    );
  }
}

export async function addGroupParticipant(
  db: Database,
  params: {
    callerId: string;
    conversationId: string;
    targetUserId: string;
    requestedRole?: ChatParticipantRole;
  },
): Promise<ManageParticipantsResult> {
  const {
    callerId,
    conversationId,
    targetUserId,
    requestedRole = 'member',
  } = params;

  const { caller, conversation: conv } = await assertManageableConversation(
    db,
    {
      conversationId,
      callerId,
      directErrorMessage: 'Cannot add members to a direct conversation',
    },
  );

  if (caller.role !== 'owner' && caller.role !== 'admin') {
    throw new ForbiddenException('Only group owners or admins can add members');
  }

  if (requestedRole !== 'member' && caller.role !== 'owner') {
    throw new ForbiddenException('Only group owners can assign elevated roles');
  }

  const targetUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);

  if (targetUsers.length === 0) {
    throw new NotFoundException('Target user not found');
  }

  if (conv.type === 'workspace') {
    if (!conv.workspaceId) {
      throw new BadRequestException('Workspace channel is missing workspaceId');
    }

    const wsUserIds = await getWorkspaceUserIds(db, conv.workspaceId);

    if (!wsUserIds.has(targetUserId)) {
      throw new BadRequestException('User is not a member of this workspace');
    }
  }

  const existingRows = await db
    .select({ id: conversationParticipants.id })
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.conversationId, conversationId),
        eq(conversationParticipants.userId, targetUserId),
      ),
    )
    .limit(1);

  if (existingRows.length > 0) {
    throw new BadRequestException(
      'User is already a member of this conversation',
    );
  }

  await mutateParticipantWithTimestamp(db, conversationId, async (tx, now) => {
    await tx.insert(conversationParticipants).values({
      id: `cpart_${randomUUID()}`,
      conversationId,
      userId: targetUserId,
      role: requestedRole,
      joinedAt: now,
    });
  });

  const conversation = await loadHydratedConversationForUser(
    db,
    conversationId,
    callerId,
  );

  return {
    conversation,
    participantUserIds: conversation.participants.map((p) => p.userId),
  };
}

export async function removeGroupParticipant(
  db: Database,
  params: {
    callerId: string;
    conversationId: string;
    targetUserId: string;
  },
): Promise<RemoveParticipantResult> {
  const { callerId, conversationId, targetUserId } = params;

  const { caller } = await assertManageableConversation(db, {
    conversationId,
    callerId,
    directErrorMessage: 'Cannot remove members from a direct conversation',
  });

  const target = await getParticipantRowOrThrow(
    db,
    conversationId,
    targetUserId,
  );

  if (callerId !== targetUserId) {
    assertCanKickParticipant(caller.role, target.role);
  } else if (target.role === 'owner') {
    const allParticipants = await db
      .select({
        userId: conversationParticipants.userId,
        role: conversationParticipants.role,
      })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));

    const otherParticipants = allParticipants.filter(
      (p) => p.userId !== targetUserId,
    );
    const hasOtherOwner = otherParticipants.some((p) => p.role === 'owner');

    if (otherParticipants.length > 0 && !hasOtherOwner) {
      throw new BadRequestException(
        'Transfer ownership to another member before leaving the group',
      );
    }
  }

  await mutateParticipantWithTimestamp(db, conversationId, async (tx) => {
    await tx
      .delete(conversationParticipants)
      .where(eq(conversationParticipants.id, target.id));
  });

  const remainingParticipantUserIds = await getParticipantUserIds(
    db,
    conversationId,
  );

  let conversation: ChatConversation | null = null;

  if (remainingParticipantUserIds.length > 0) {
    const viewerId = remainingParticipantUserIds.includes(callerId)
      ? callerId
      : remainingParticipantUserIds[0];
    conversation = await loadHydratedConversationForUser(
      db,
      conversationId,
      viewerId,
    );
  }

  return {
    conversation,
    remainingParticipantUserIds,
    removedUserId: targetUserId,
  };
}

export async function updateGroupParticipantRole(
  db: Database,
  params: {
    callerId: string;
    conversationId: string;
    targetUserId: string;
    newRole: ChatParticipantRole;
  },
): Promise<ManageParticipantsResult> {
  const { callerId, conversationId, targetUserId, newRole } = params;

  const { caller } = await assertManageableConversation(db, {
    conversationId,
    callerId,
    directErrorMessage: 'Cannot change roles in a direct conversation',
  });

  if (caller.role !== 'owner') {
    throw new ForbiddenException('Only group owners can change member roles');
  }

  const target = await getParticipantRowOrThrow(
    db,
    conversationId,
    targetUserId,
  );

  if (target.role === 'owner' && newRole !== 'owner') {
    const owners = await db
      .select({ id: conversationParticipants.id })
      .from(conversationParticipants)
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.role, 'owner'),
        ),
      );

    if (owners.length <= 1) {
      throw new BadRequestException('Group must have at least one owner');
    }
  }

  if (target.role !== newRole) {
    await mutateParticipantWithTimestamp(db, conversationId, async (tx) => {
      await tx
        .update(conversationParticipants)
        .set({ role: newRole })
        .where(eq(conversationParticipants.id, target.id));
    });
  }

  const conversation = await loadHydratedConversationForUser(
    db,
    conversationId,
    callerId,
  );

  return {
    conversation,
    participantUserIds: conversation.participants.map((p) => p.userId),
  };
}
