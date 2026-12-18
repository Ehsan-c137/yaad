import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MarkdownNoteMutationHandler } from '../markdown-note-mutation.handler.js';

describe('MarkdownNoteMutationHandler', () => {
  let mockTx: any;
  const handler = new MarkdownNoteMutationHandler();

  beforeEach(() => {
    mockTx = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      delete: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    };
  });

  it('has entityType "markdown_note"', () => {
    expect(handler.entityType).toBe('markdown_note');
  });

  it('upserts markdown note', async () => {
    await handler.apply({
      tx: mockTx,
      mutation: {
        clientMutationId: 'mut_md_1',
        entityType: 'markdown_note',
        entityId: 'md_1',
        operation: 'upsert',
        payload: {
          id: 'md_1',
          workspaceId: 'ws_1',
          title: 'Prompt',
          folder: '',
          content: '# Prompt',
          createdAt: 1,
          updatedAt: 2,
        },
      },
      version: 9,
      workspaceId: 'ws_1',
    });

    expect(mockTx.insert).toHaveBeenCalled();
  });

  it('deletes markdown note', async () => {
    await handler.apply({
      tx: mockTx,
      mutation: {
        clientMutationId: 'mut_md_2',
        entityType: 'markdown_note',
        entityId: 'md_1',
        operation: 'delete',
        payload: { id: 'md_1' },
      },
      version: 10,
      workspaceId: 'ws_1',
    });

    expect(mockTx.delete).toHaveBeenCalled();
  });
});
