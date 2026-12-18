import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { SyncEntityType } from '../dto/sync.dto.js';
import type {
  MutationContext,
  MutationHandler,
} from './mutation-handler.interface.js';

import { markdownNotes } from '../../../database/schema.js';

@Injectable()
export class MarkdownNoteMutationHandler implements MutationHandler {
  get entityType(): SyncEntityType {
    return 'markdown_note';
  }

  async apply({
    tx,
    mutation,
    version,
    workspaceId,
  }: MutationContext): Promise<void> {
    if (mutation.operation === 'upsert') {
      await tx
        .insert(markdownNotes)
        .values({
          id: mutation.entityId,
          workspaceId,
          version,
          content: mutation.payload,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: markdownNotes.id,
          set: {
            version,
            content: mutation.payload,
            updatedAt: new Date(),
          },
          setWhere: eq(markdownNotes.workspaceId, workspaceId),
        });
    }
    if (mutation.operation === 'delete') {
      await tx
        .delete(markdownNotes)
        .where(
          and(
            eq(markdownNotes.id, mutation.entityId),
            eq(markdownNotes.workspaceId, workspaceId),
          ),
        );
    }
  }
}
