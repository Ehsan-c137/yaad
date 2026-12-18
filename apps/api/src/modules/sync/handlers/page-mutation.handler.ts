import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { SyncEntityType } from '../dto/sync.dto.js';
import type {
  MutationContext,
  MutationHandler,
} from './mutation-handler.interface.js';

import { pages } from '../../../database/schema.js';

@Injectable()
export class PageMutationHandler implements MutationHandler {
  get entityType(): SyncEntityType {
    return 'page';
  }

  async apply({
    tx,
    mutation,
    version,
    workspaceId,
  }: MutationContext): Promise<void> {
    if (mutation.operation === 'upsert') {
      await tx
        .insert(pages)
        .values({
          id: mutation.entityId,
          workspaceId,
          parentId: mutation.payload.parentId ?? null,
          title: mutation.payload.title ?? 'Untitled',
          icon: mutation.payload.icon ?? null,
          isBookmarked: mutation.payload.isBookmarked ?? false,
          isDeleted: mutation.payload.isDeleted ?? false,
          deletedAt: mutation.payload.deletedAt
            ? new Date(mutation.payload.deletedAt)
            : null,
          version,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: pages.id,
          set: {
            parentId: mutation.payload.parentId ?? null,
            title: mutation.payload.title ?? 'Untitled',
            icon: mutation.payload.icon ?? null,
            isBookmarked: mutation.payload.isBookmarked ?? false,
            isDeleted: mutation.payload.isDeleted ?? false,
            deletedAt: mutation.payload.deletedAt
              ? new Date(mutation.payload.deletedAt)
              : null,
            version,
            updatedAt: new Date(),
          },
          setWhere: eq(pages.workspaceId, workspaceId),
        });
    } else if (mutation.operation === 'delete') {
      // Tombstone soft delete
      await tx
        .update(pages)
        .set({
          isDeleted: true,
          deletedAt: new Date(),
          version,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(pages.id, mutation.entityId),
            eq(pages.workspaceId, workspaceId),
          ),
        );
    }
  }
}
