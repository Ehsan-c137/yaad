import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SYNC_ENTITY_TYPES } from '../../dto/sync.dto.js';
import { CalendarCategoryMutationHandler } from '../calendar-category-mutation.handler.js';
import { CalendarEventMutationHandler } from '../calendar-event-mutation.handler.js';
import { DocumentMutationHandler } from '../document-mutation.handler.js';
import { MarkdownNoteMutationHandler } from '../markdown-note-mutation.handler.js';
import { PageMutationHandler } from '../page-mutation.handler.js';
import { SyncHandlerRegistry } from '../sync-handler.registry.js';
import { TagMutationHandler } from '../tag-mutation.handler.js';
import { WorkspaceMutationHandler } from '../workspace-mutation.handler.js';
import { WorkspaceTreeMutationHandler } from '../workspace-tree-mutation.handler.js';

describe('SyncHandlerRegistry', () => {
  let registry: SyncHandlerRegistry;
  let closeModule: () => Promise<void>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PageMutationHandler,
        DocumentMutationHandler,
        WorkspaceTreeMutationHandler,
        WorkspaceMutationHandler,
        TagMutationHandler,
        CalendarEventMutationHandler,
        CalendarCategoryMutationHandler,
        MarkdownNoteMutationHandler,
        SyncHandlerRegistry,
      ],
    }).compile();

    await moduleRef.init();
    registry = moduleRef.get(SyncHandlerRegistry);
    closeModule = () => moduleRef.close();
  });

  afterEach(async () => {
    await closeModule();
  });

  it('registers handlers for every supported entityType via Nest DI', () => {
    for (const entityType of SYNC_ENTITY_TYPES) {
      const handler = registry.get(entityType);
      expect(handler).toBeDefined();
      expect(handler.entityType).toBe(entityType);
    }
  });

  it('throws BadRequestException for an unsupported entityType', () => {
    expect(() => registry.get('unknown' as any)).toThrow(BadRequestException);
  });
});
