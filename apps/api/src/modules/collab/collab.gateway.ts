import type { Server, WebSocket } from 'ws';

import { Inject, Logger, Optional } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import type {
  AwarenessUpdatePayload,
  ClientContext,
  JoinRoomPayload,
  SyncUpdatePayload,
  TreeUpdatePayload,
} from './collab-protocol.ts';
import type { IRoomManager } from './interfaces/room-manager.interface.js';

import { AuthService } from '../auth/auth.service.js';
import { CollabConnectionRegistry } from './collab-connection.registry.js';
import {
  extractPayload,
  rejectSocket,
  sendError,
  sendJson,
  serializeEnvelope,
  WS_READY_OPEN,
} from './collab-protocol.js';
import { ROOM_MANAGER } from './collab.tokens.js';

interface AuthResult {
  userId: string;
  role: string;
}

@WebSocketGateway({
  path: '/collab',
})
export class CollabGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(CollabGateway.name);
  @WebSocketServer()
  server!: Server;

  constructor(
    @Inject(ROOM_MANAGER)
    private readonly roomManager: IRoomManager,
    @Optional()
    private readonly authService?: AuthService,
    @Optional()
    private readonly registry: CollabConnectionRegistry = new CollabConnectionRegistry(),
  ) {}

  handleConnection(client: WebSocket): void {
    this.registry.registerClient(client);
    this.logger.debug('Collab client connected');
  }

  handleDisconnect(client: WebSocket): void {
    this.leaveCurrentRoom(client);
    this.registry.unregisterClient(client);
    this.logger.debug('Collab client disconnected');
  }

  /**
   * Client joins a collaborative document room and initiates the two-step sync protocol.
   */
  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): Promise<void> {
    const { workspaceId, documentId, token, stateVector } =
      extractPayload<JoinRoomPayload>(rawData);

    if (!workspaceId || !documentId) {
      this.logger.warn(
        `join-room received without workspaceId or documentId: ${JSON.stringify(rawData)}`,
      );
      return;
    }

    const auth = await this.authenticateJoin(client, workspaceId, token);
    if (!auth) return;

    this.leaveRoomIfSwitching(client, workspaceId, documentId);

    const subscribers = this.registry.joinRoom(client, {
      workspaceId,
      documentId,
      userId: auth.userId,
      role: auth.role,
    });

    await this.roomManager.acquireRoom(workspaceId, documentId);
    await this.sendInitialSync(client, {
      workspaceId,
      documentId,
      stateVector,
    });
    this.registry.sendExistingPeersAwareness(client, documentId, subscribers);

    this.logger.debug(`Client joined room ${workspaceId}:${documentId}`);
  }

  /**
   * Handles continuous incremental binary CRDT updates from a client.
   */
  @SubscribeMessage('sync-update')
  async handleSyncUpdate(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): Promise<void> {
    const { workspaceId, documentId, update } =
      extractPayload<SyncUpdatePayload>(rawData);

    if (!workspaceId || !documentId || !update) return;

    const ctx = this.registry.getAuthorizedContext(
      client,
      workspaceId,
      documentId,
    );

    if (
      !ctx ||
      !this.assertCanEdit(
        client,
        ctx,
        'Forbidden: read-only members (viewers) cannot send document edits',
      )
    ) {
      return;
    }

    this.registry.broadcastToRoom({
      workspaceId,
      documentId,
      message: {
        event: 'sync-update',
        documentId,
        update,
      },
      excludeClient: client,
    });

    try {
      const binaryUpdate = Buffer.from(update, 'base64');
      await this.roomManager.applyUpdate(workspaceId, documentId, binaryUpdate);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Could not persist CRDT update for ${documentId}: ${message}`,
      );
    }
  }

  /**
   * Relays ephemeral presence / cursor awareness to all other clients in the room.
   */
  @SubscribeMessage('awareness-update')
  handleAwarenessUpdate(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): void {
    const { workspaceId, documentId, awarenessData } =
      extractPayload<AwarenessUpdatePayload>(rawData);

    if (!workspaceId || !documentId) return;

    const ctx = this.registry.getAuthorizedContext(
      client,
      workspaceId,
      documentId,
    );
    if (!ctx) return;

    ctx.awarenessData = awarenessData;

    this.registry.broadcastToRoom({
      workspaceId,
      documentId,
      message: {
        event: 'awareness-update',
        documentId,
        awarenessData,
      },
      excludeClient: client,
    });
  }

  /**
   * Relays real-time workspace tree (sidebar page hierarchy) updates to all clients in the workspace.
   */
  @SubscribeMessage('tree-update')
  handleTreeUpdate(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() rawData: unknown,
  ): void {
    const { workspaceId, tree } = extractPayload<TreeUpdatePayload>(rawData);

    if (!workspaceId || !tree) return;

    const ctx = this.registry.getAuthorizedContext(client, workspaceId);

    if (
      !ctx ||
      !this.assertCanEdit(
        client,
        ctx,
        'Forbidden: read-only members (viewers) cannot reorganize workspace tree',
      )
    ) {
      return;
    }

    this.registry.broadcastToWorkspace(
      workspaceId,
      {
        event: 'tree-update',
        workspaceId,
        tree,
      },
      client,
    );
  }

  /**
   * Broadcasts a real-time role change event to all active sessions of a user in a workspace.
   */
  notifyMemberRoleUpdated(
    workspaceId: string,
    userId: string,
    newRole: string,
  ): void {
    const payload = serializeEnvelope({
      event: 'member-role-updated',
      workspaceId,
      userId,
      role: newRole,
    });

    this.registry.forEachWorkspaceUser(workspaceId, userId, (peer, ctx) => {
      ctx.role = newRole;

      if (peer.readyState === WS_READY_OPEN) {
        peer.send(payload);
      }
    });
  }

  /**
   * Notifies and disconnects a kicked member from the workspace sessions in real-time.
   */
  notifyMemberRemoved(workspaceId: string, userId: string): void {
    const payload = serializeEnvelope({
      event: 'member-kicked',
      workspaceId,
      userId,
    });

    this.registry.forEachWorkspaceUser(workspaceId, userId, (peer) => {
      if (peer.readyState !== WS_READY_OPEN) return;

      peer.send(payload);

      try {
        peer.close(4003, 'Removed from workspace');
      } catch {
        // Ignore socket close error if already terminating
      }
    });
  }

  private async authenticateJoin(
    client: WebSocket,
    workspaceId: string,
    token?: string,
  ): Promise<AuthResult | null> {
    if (!this.authService) {
      return { userId: 'anonymous', role: 'member' };
    }

    if (!token) {
      rejectSocket(client, {
        code: 4001,
        reason: 'Unauthorized',
        message: `Unauthorized: authentication token required for workspace ${workspaceId}`,
      });
      return null;
    }

    try {
      const payload = await this.authService.verifyToken(token);
      const isMember = await this.authService.isUserMemberOfWorkspace(
        payload.sub,
        workspaceId,
      );

      if (!isMember) {
        rejectSocket(client, {
          code: 4003,
          reason: 'Forbidden',
          message: `Forbidden: not an authorized member of workspace ${workspaceId}`,
        });
        return null;
      }

      const role =
        (await this.authService.getUserRole(payload.sub, workspaceId)) ??
        'member';
      return { userId: payload.sub, role };
    } catch {
      rejectSocket(client, {
        code: 4001,
        reason: 'Unauthorized',
        message: 'Unauthorized: invalid or expired authentication token',
      });
      return null;
    }
  }

  private leaveRoomIfSwitching(
    client: WebSocket,
    workspaceId: string,
    documentId: string,
  ): void {
    const previousCtx = this.registry.getContext(client);

    if (
      previousCtx?.workspaceId !== workspaceId ||
      previousCtx.documentId !== documentId
    ) {
      this.leaveCurrentRoom(client);
    }
  }

  private leaveCurrentRoom(client: WebSocket): void {
    const left = this.registry.leaveRoom(client);
    if (!left) return;

    this.roomManager.releaseRoom(left.workspaceId, left.documentId);

    this.registry.broadcastToRoom({
      workspaceId: left.workspaceId,
      documentId: left.documentId,
      message: {
        event: 'peer-leave',
        documentId: left.documentId,
        userId: left.userId,
      },
      excludeClient: client,
    });
  }

  private async sendInitialSync(
    client: WebSocket,
    params: {
      workspaceId: string;
      documentId: string;
      stateVector?: string;
    },
  ): Promise<void> {
    const { workspaceId, documentId, stateVector } = params;
    const clientVector = stateVector
      ? Buffer.from(stateVector, 'base64')
      : undefined;
    const diffUpdate = await this.roomManager.getDiffUpdate(
      workspaceId,
      documentId,
      clientVector,
    );
    const diffUpdateBase64 = Buffer.from(diffUpdate).toString('base64');

    sendJson(client, {
      event: 'sync-step-2',
      documentId,
      update: diffUpdateBase64,
      data: {
        documentId,
        update: diffUpdateBase64,
      },
    });
  }

  private assertCanEdit(
    client: WebSocket,
    ctx: ClientContext,
    errorMessage: string,
  ): boolean {
    if (ctx.role === 'viewer') {
      sendError(client, errorMessage);
      return false;
    }

    return true;
  }
}
