import type { OnModuleDestroy } from '@nestjs/common';
import type { ChatWsServerEvent } from '@yaad/core/types/chat.js';
import type { Server, WebSocket } from 'ws';

import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { AuthService } from '../auth/auth.service.js';
import { ChatService } from './chat.service.js';

const WS_READY_OPEN = 1;
const AUTH_TIMEOUT_MS = 5000;

@WebSocketGateway({
  path: '/chat',
})
export class ChatGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(ChatGateway.name);
  private readonly socketToUser = new Map<WebSocket, string>();
  private readonly userSockets = new Map<string, Set<WebSocket>>();
  private readonly authTimers = new Map<
    WebSocket,
    ReturnType<typeof setTimeout>
  >();
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly chatService: ChatService,
    private readonly authService: AuthService,
  ) {}

  onModuleDestroy(): void {
    for (const timer of this.authTimers.values()) {
      clearTimeout(timer);
    }

    this.authTimers.clear();
  }

  handleConnection(client: WebSocket): void {
    this.clearAuthTimer(client);

    const timer = setTimeout(() => {
      this.authTimers.delete(client);

      if (!this.socketToUser.has(client)) {
        this.rejectUnauthorized(client, 'Authentication timeout');
      }
    }, AUTH_TIMEOUT_MS);

    this.authTimers.set(client, timer);
    this.logger.debug('Chat socket connected, awaiting auth');
  }

  handleDisconnect(client: WebSocket): void {
    this.clearAuthTimer(client);
    const userId = this.socketToUser.get(client);

    if (userId) {
      const sockets = this.userSockets.get(userId);

      if (sockets) {
        sockets.delete(client);

        if (sockets.size === 0) {
          this.userSockets.delete(userId);
        }
      }

      this.socketToUser.delete(client);
    }

    this.logger.debug('Chat socket disconnected');
  }

  private clearAuthTimer(client: WebSocket): void {
    const timer = this.authTimers.get(client);

    if (timer) {
      clearTimeout(timer);
      this.authTimers.delete(client);
    }
  }

  private rejectUnauthorized(client: WebSocket, message: string): void {
    this.sendEvent(client, {
      event: 'error',
      data: { message, code: 'UNAUTHORIZED' },
    });
    client.close(4001, 'Unauthorized');
  }

  private extractPayload<T extends Record<string, unknown>>(
    rawData: unknown,
  ): T {
    if (
      rawData &&
      typeof rawData === 'object' &&
      'data' in rawData &&
      rawData.data &&
      typeof rawData.data === 'object'
    ) {
      return rawData.data as T;
    }

    return (rawData && typeof rawData === 'object' ? rawData : {}) as T;
  }

  private sendEvent(client: WebSocket, payload: ChatWsServerEvent): void {
    if (client.readyState === WS_READY_OPEN) {
      client.send(JSON.stringify(payload));
    }
  }

  emitToUser(userId: string, payload: ChatWsServerEvent): void {
    this.emitToUsers([userId], payload);
  }

  emitToUsers(
    userIds: Iterable<string>,
    payload: ChatWsServerEvent,
    excludeSocket?: WebSocket,
  ): void {
    const serialized = JSON.stringify(payload);
    const seen = new Set<string>();

    for (const userId of userIds) {
      if (seen.has(userId)) continue;
      seen.add(userId);

      const sockets = this.userSockets.get(userId);
      if (!sockets) continue;

      for (const socket of sockets) {
        if (socket !== excludeSocket && socket.readyState === WS_READY_OPEN) {
          socket.send(serialized);
        }
      }
    }
  }

  private requireAuthenticatedUser(client: WebSocket): string | null {
    const userId = this.socketToUser.get(client);

    if (!userId) {
      this.rejectUnauthorized(
        client,
        'Unauthorized: authenticate socket first',
      );
      return null;
    }

    return userId;
  }

  @SubscribeMessage('auth')
  async handleAuth(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): Promise<void> {
    this.clearAuthTimer(client);
    const data = this.extractPayload<{ token?: string }>(rawData);
    const { token } = data;

    if (!token) {
      this.rejectUnauthorized(client, 'Missing authentication token');
      return;
    }

    try {
      const payload = await this.authService.verifyToken(token);
      const previousUser = this.socketToUser.get(client);

      if (previousUser && previousUser !== payload.sub) {
        this.userSockets.get(previousUser)?.delete(client);
      }

      this.socketToUser.set(client, payload.sub);
      let sockets = this.userSockets.get(payload.sub);

      if (!sockets) {
        sockets = new Set();
        this.userSockets.set(payload.sub, sockets);
      }

      sockets.add(client);

      this.sendEvent(client, {
        event: 'auth:ok',
        data: { userId: payload.sub },
      });
    } catch {
      this.rejectUnauthorized(
        client,
        'Invalid or expired authentication token',
      );
    }
  }

  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: WebSocket): void {
    this.sendEvent(client, { event: 'pong' });
  }

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): Promise<void> {
    const userId = this.requireAuthenticatedUser(client);
    if (!userId) return;

    const data = this.extractPayload<{
      conversationId?: string;
      clientMessageId?: string;
      body?: string;
    }>(rawData);

    if (
      !data.conversationId ||
      !data.clientMessageId ||
      typeof data.body !== 'string'
    ) {
      this.sendEvent(client, {
        event: 'error',
        data: {
          message: 'conversationId, clientMessageId, and body are required',
          clientMessageId: data.clientMessageId,
          code: 'BAD_REQUEST',
        },
      });
      return;
    }

    try {
      const result = await this.chatService.sendMessage({
        senderId: userId,
        conversationId: data.conversationId,
        clientMessageId: data.clientMessageId,
        rawBody: data.body,
      });

      this.sendEvent(client, {
        event: 'message:ack',
        data: {
          clientMessageId: data.clientMessageId,
          message: result.message,
        },
      });

      if (!result.isDuplicate) {
        this.emitToUsers(
          result.participantUserIds,
          {
            event: 'message:new',
            data: { message: result.message },
          },
          client,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to send message';
      this.sendEvent(client, {
        event: 'error',
        data: {
          message,
          clientMessageId: data.clientMessageId,
          code: 'SEND_FAILED',
        },
      });
    }
  }

  @SubscribeMessage('message:read')
  async handleMarkRead(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): Promise<void> {
    const userId = this.requireAuthenticatedUser(client);
    if (!userId) return;

    const data = this.extractPayload<{
      conversationId?: string;
      lastReadMessageId?: string;
    }>(rawData);

    if (!data.conversationId || !data.lastReadMessageId) {
      this.sendEvent(client, {
        event: 'error',
        data: {
          message: 'conversationId and lastReadMessageId are required',
          code: 'BAD_REQUEST',
        },
      });
      return;
    }

    try {
      const result = await this.chatService.markRead(
        userId,
        data.conversationId,
        data.lastReadMessageId,
      );

      this.emitToUsers(result.participantUserIds, {
        event: 'read:updated',
        data: {
          conversationId: result.conversationId,
          userId: result.userId,
          lastReadMessageId: result.lastReadMessageId,
          lastReadAt: result.lastReadAt,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to update read cursor';
      this.sendEvent(client, {
        event: 'error',
        data: { message, code: 'READ_FAILED' },
      });
    }
  }
}
