import type { OnModuleInit } from '@nestjs/common';

import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import type { SyncEntityType } from '../dto/sync.dto.js';
import type { MutationHandler } from './mutation-handler.interface.js';

import { CalendarCategoryMutationHandler } from './calendar-category-mutation.handler.js';
import { CalendarEventMutationHandler } from './calendar-event-mutation.handler.js';
import { DocumentMutationHandler } from './document-mutation.handler.js';
import { MarkdownNoteMutationHandler } from './markdown-note-mutation.handler.js';
import { PageMutationHandler } from './page-mutation.handler.js';
import { TagMutationHandler } from './tag-mutation.handler.js';
import { WorkspaceMutationHandler } from './workspace-mutation.handler.js';
import { WorkspaceTreeMutationHandler } from './workspace-tree-mutation.handler.js';

@Injectable()
export class SyncHandlerRegistry implements OnModuleInit {
  private readonly handlers = new Map<SyncEntityType, MutationHandler>();
  @Inject(PageMutationHandler)
  private readonly pageHandler!: PageMutationHandler;
  @Inject(DocumentMutationHandler)
  private readonly documentHandler!: DocumentMutationHandler;
  @Inject(WorkspaceTreeMutationHandler)
  private readonly treeHandler!: WorkspaceTreeMutationHandler;
  @Inject(WorkspaceMutationHandler)
  private readonly workspaceHandler!: WorkspaceMutationHandler;
  @Inject(TagMutationHandler)
  private readonly tagHandler!: TagMutationHandler;
  @Inject(CalendarEventMutationHandler)
  private readonly calendarEventHandler!: CalendarEventMutationHandler;
  @Inject(CalendarCategoryMutationHandler)
  private readonly calendarCategoryHandler!: CalendarCategoryMutationHandler;
  @Inject(MarkdownNoteMutationHandler)
  private readonly markdownNoteHandler!: MarkdownNoteMutationHandler;

  onModuleInit(): void {
    this.register(this.pageHandler);
    this.register(this.documentHandler);
    this.register(this.treeHandler);
    this.register(this.workspaceHandler);
    this.register(this.tagHandler);
    this.register(this.calendarEventHandler);
    this.register(this.calendarCategoryHandler);
    this.register(this.markdownNoteHandler);
  }

  register(handler: MutationHandler): void {
    this.handlers.set(handler.entityType, handler);
  }

  get(entityType: SyncEntityType): MutationHandler {
    const handler = this.handlers.get(entityType);

    if (!handler) {
      throw new BadRequestException(
        `Unsupported entity type for synchronization: "${entityType}"`,
      );
    }

    return handler;
  }
}
