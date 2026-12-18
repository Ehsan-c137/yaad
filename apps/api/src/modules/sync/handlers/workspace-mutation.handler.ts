import { ForbiddenException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { SyncEntityType } from '../dto/sync.dto.js';
import type {
  MutationContext,
  MutationHandler,
} from './mutation-handler.interface.js';

import { workspaces } from '../../../database/schema.js';

@Injectable()
export class WorkspaceMutationHandler implements MutationHandler {
  get entityType(): SyncEntityType {
    return 'workspace';
  }

  async apply({ tx, mutation, workspaceId }: MutationContext): Promise<void> {
    if (mutation.entityId && mutation.entityId !== workspaceId) {
      throw new ForbiddenException(
        'Cannot apply workspace mutation to a different workspace',
      );
    }

    if (mutation.operation === 'upsert') {
      const updateData: Record<string, any> = {
        updatedAt: new Date(),
      };

      if (mutation.payload?.name) {
        updateData.name = mutation.payload.name;
      }

      if (mutation.payload?.isDeleted !== undefined) {
        updateData.isDeleted = Boolean(mutation.payload.isDeleted);
        updateData.deletedAt = updateData.isDeleted ? new Date() : null;
      }

      await tx
        .update(workspaces)
        .set(updateData)
        .where(eq(workspaces.id, workspaceId));
    } else if (mutation.operation === 'delete') {
      await tx
        .update(workspaces)
        .set({
          isDeleted: true,
          deletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(workspaces.id, workspaceId));
    }
  }
}
