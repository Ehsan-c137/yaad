import type {
  ChatContact,
  ChatConversation,
  PaginatedMessagesResponse,
} from '@yaad/core/types/chat.js';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';
import {
  CreateConversationDto,
  CreateDirectConversationDto,
  GetMessagesQueryDto,
  MarkReadDto,
} from './dto/chat.dto.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    email: string;
  };
}

@UseGuards(JwtAuthGuard)
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  private async broadcastConversationUpsert(
    conversation: ChatConversation,
  ): Promise<void> {
    await Promise.all(
      conversation.participants.map(async (participant) => {
        const view = await this.chatService.getConversationForUser(
          conversation.id,
          participant.userId,
        );
        this.chatGateway.emitToUser(participant.userId, {
          event: 'conversation:upsert',
          data: { conversation: view },
        });
      }),
    );
  }

  /**
   * Returns workspace collaborators and optionally searches signed-up users by email.
   */
  @Get('contacts')
  async getContacts(
    @Req() req: AuthenticatedRequest,
    @Query('q') query?: string,
  ): Promise<ChatContact[]> {
    return this.chatService.getContacts(req.user.id, query);
  }

  /**
   * Lists all conversations for the authenticated user.
   */
  @Get('conversations')
  async listConversations(
    @Req() req: AuthenticatedRequest,
  ): Promise<ChatConversation[]> {
    return this.chatService.listConversations(req.user.id);
  }

  /**
   * Finds or creates a 1:1 direct conversation with targetUserId.
   */
  @Post('conversations/direct')
  @HttpCode(HttpStatus.OK)
  async getOrCreateDirect(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateDirectConversationDto,
  ): Promise<ChatConversation> {
    const { conversation, created } =
      await this.chatService.getOrCreateDirectConversation(
        req.user.id,
        dto.targetUserId,
      );

    if (created) {
      await this.broadcastConversationUpsert(conversation);
    }

    return conversation;
  }

  /**
   * Creates a group or workspace channel conversation.
   */
  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  async createConversation(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateConversationDto,
  ): Promise<ChatConversation> {
    const conversation = await this.chatService.createConversation(
      req.user.id,
      dto,
    );

    await this.broadcastConversationUpsert(conversation);
    return conversation;
  }

  /**
   * Fetches cursor-paginated message history for a conversation.
   */
  @Get('conversations/:conversationId/messages')
  async getMessages(
    @Req() req: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
    @Query() query: GetMessagesQueryDto,
  ): Promise<PaginatedMessagesResponse> {
    return this.chatService.getMessages(req.user.id, conversationId, {
      cursor: query.cursor,
      limit: query.limit ?? 50,
    });
  }

  /**
   * Updates the authenticated user's read cursor for a conversation.
   */
  @Post('conversations/:conversationId/read')
  @HttpCode(HttpStatus.OK)
  async markRead(
    @Req() req: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
    @Body() dto: MarkReadDto,
  ) {
    const result = await this.chatService.markRead(
      req.user.id,
      conversationId,
      dto.lastReadMessageId,
    );

    this.chatGateway.emitToUsers(result.participantUserIds, {
      event: 'read:updated',
      data: {
        conversationId: result.conversationId,
        userId: result.userId,
        lastReadMessageId: result.lastReadMessageId,
        lastReadAt: result.lastReadAt,
      },
    });

    return {
      conversationId: result.conversationId,
      lastReadMessageId: result.lastReadMessageId,
      lastReadAt: result.lastReadAt,
    };
  }
}
