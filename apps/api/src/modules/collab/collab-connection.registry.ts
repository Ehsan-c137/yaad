import type { WebSocket } from 'ws';

import { Injectable } from '@nestjs/common';

import type { ClientContext } from './collab-protocol.js';

import {
  sendError,
  sendJson,
  serializeEnvelope,
  WS_READY_OPEN,
} from './collab-protocol.js';

export interface LeftRoomInfo {
  workspaceId: string;
  documentId: string;
  userId?: string;
}

/**
 * Tracks active WebSocket client contexts, room subscriptions, and fan-out messaging.
 */
@Injectable()
export class CollabConnectionRegistry {
  private readonly clientContexts = new Map<WebSocket, ClientContext>();
  private readonly roomSubscribers = new Map<string, Set<WebSocket>>();

  private getRoomKey(workspaceId: string, documentId: string): string {
    return `${workspaceId}:${documentId}`;
  }

  registerClient(client: WebSocket): void {
    this.clientContexts.set(client, {});
  }

  unregisterClient(client: WebSocket): void {
    this.clientContexts.delete(client);
  }

  getContext(client: WebSocket): ClientContext | undefined {
    return this.clientContexts.get(client);
  }

  /**
   * Ensures the socket has joined the target workspace (and document room when specified).
   */
  getAuthorizedContext(
    client: WebSocket,
    workspaceId: string,
    documentId?: string,
  ): ClientContext | null {
    const ctx = this.clientContexts.get(client);
    const hasWorkspace = ctx?.workspaceId === workspaceId;
    const hasDocument = documentId ? ctx?.documentId === documentId : true;

    if (!ctx || !hasWorkspace || !hasDocument) {
      sendError(client, 'Unauthorized: join room before sending updates');
      return null;
    }

    return ctx;
  }

  /**
   * Registers a client in a document room and updates its session context.
   */
  joinRoom(
    client: WebSocket,
    params: {
      workspaceId: string;
      documentId: string;
      userId: string;
      role: string;
    },
  ): Set<WebSocket> {
    const { workspaceId, documentId, userId, role } = params;
    const ctx = this.clientContexts.get(client) ?? {};
    ctx.workspaceId = workspaceId;
    ctx.documentId = documentId;
    ctx.userId = userId;
    ctx.role = role;
    this.clientContexts.set(client, ctx);

    const roomKey = this.getRoomKey(workspaceId, documentId);
    let subscribers = this.roomSubscribers.get(roomKey);

    if (!subscribers) {
      subscribers = new Set<WebSocket>();
      this.roomSubscribers.set(roomKey, subscribers);
    }

    subscribers.add(client);
    return subscribers;
  }

  /**
   * Removes a client from its active room subscription, returning the room metadata if joined.
   */
  leaveRoom(client: WebSocket): LeftRoomInfo | null {
    const ctx = this.clientContexts.get(client);
    if (!ctx?.workspaceId || !ctx.documentId) return null;

    const roomKey = this.getRoomKey(ctx.workspaceId, ctx.documentId);
    const subscribers = this.roomSubscribers.get(roomKey);

    if (subscribers) {
      subscribers.delete(client);

      if (subscribers.size === 0) {
        this.roomSubscribers.delete(roomKey);
      }
    }

    const awarenessUser = (
      ctx.awarenessData as { user?: { id?: string } } | undefined
    )?.user?.id;

    return {
      workspaceId: ctx.workspaceId,
      documentId: ctx.documentId,
      userId: ctx.userId ?? awarenessUser,
    };
  }

  /**
   * Sends existing peers' awareness snapshots to a newly joined client.
   */
  sendExistingPeersAwareness(
    client: WebSocket,
    documentId: string,
    subscribers: Set<WebSocket>,
  ): void {
    for (const peer of subscribers) {
      if (peer === client || peer.readyState !== WS_READY_OPEN) continue;

      const peerCtx = this.clientContexts.get(peer);

      if (peerCtx?.awarenessData) {
        sendJson(client, {
          event: 'awareness-update',
          documentId,
          awarenessData: peerCtx.awarenessData,
          data: {
            documentId,
            awarenessData: peerCtx.awarenessData,
          },
        });
      }
    }
  }

  /**
   * Broadcasts a message to subscribers of a specific document room.
   */
  broadcastToRoom({
    workspaceId,
    documentId,
    message,
    excludeClient,
  }: {
    workspaceId: string;
    documentId: string;
    message: Record<string, unknown>;
    excludeClient?: WebSocket;
  }): void {
    const subscribers = this.roomSubscribers.get(
      this.getRoomKey(workspaceId, documentId),
    );
    if (!subscribers) return;

    const payload = serializeEnvelope(message);

    for (const peer of subscribers) {
      if (peer !== excludeClient && peer.readyState === WS_READY_OPEN) {
        peer.send(payload);
      }
    }
  }

  /**
   * Broadcasts a message to all active clients connected to a workspace.
   */
  broadcastToWorkspace(
    workspaceId: string,
    message: Record<string, unknown>,
    excludeClient?: WebSocket,
  ): void {
    const payload = serializeEnvelope(message);

    for (const [peer, ctx] of this.clientContexts.entries()) {
      if (
        peer !== excludeClient &&
        ctx.workspaceId === workspaceId &&
        peer.readyState === WS_READY_OPEN
      ) {
        peer.send(payload);
      }
    }
  }

  /**
   * Iterates over all active sockets belonging to a given user in a workspace.
   */
  forEachWorkspaceUser(
    workspaceId: string,
    userId: string,
    visitor: (peer: WebSocket, ctx: ClientContext) => void,
  ): void {
    for (const [peer, ctx] of this.clientContexts.entries()) {
      const awarenessUser = (
        ctx.awarenessData as { user?: { id?: string } } | undefined
      )?.user?.id;
      const peerUserId = ctx.userId ?? awarenessUser;

      if (ctx.workspaceId === workspaceId && peerUserId === userId) {
        visitor(peer, ctx);
      }
    }
  }
}
