import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CollabConnectionRegistry } from './collab-connection.registry.js';
import { extractPayload } from './collab-protocol.js';

describe('CollabConnectionRegistry', () => {
  let registry: CollabConnectionRegistry;

  beforeEach(() => {
    registry = new CollabConnectionRegistry();
  });

  it('tracks client context across joinRoom and leaveRoom', () => {
    const socket: any = { send: vi.fn(), readyState: 1 };
    registry.registerClient(socket);

    const subscribers = registry.joinRoom(socket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      userId: 'user_1',
      role: 'owner',
    });

    expect(subscribers.has(socket)).toBe(true);
    expect(
      registry.getAuthorizedContext(socket, 'ws_1', 'doc_1'),
    ).toMatchObject({
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      userId: 'user_1',
      role: 'owner',
    });

    const left = registry.leaveRoom(socket);
    expect(left).toEqual({
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      userId: 'user_1',
    });

    registry.unregisterClient(socket);
    expect(registry.getContext(socket)).toBeUndefined();
  });

  it('rejects getAuthorizedContext when socket joined a different room', () => {
    const socket: any = { send: vi.fn(), readyState: 1 };
    registry.registerClient(socket);
    registry.joinRoom(socket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      userId: 'user_1',
      role: 'member',
    });

    expect(registry.getAuthorizedContext(socket, 'ws_2', 'doc_1')).toBeNull();
    expect(registry.getAuthorizedContext(socket, 'ws_1', 'doc_2')).toBeNull();
    expect(socket.send).toHaveBeenCalledTimes(2);
  });

  it('broadcasts to workspace clients excluding sender', () => {
    const sender: any = { send: vi.fn(), readyState: 1 };
    const peerSameWs: any = { send: vi.fn(), readyState: 1 };
    const peerOtherWs: any = { send: vi.fn(), readyState: 1 };

    for (const s of [sender, peerSameWs, peerOtherWs]) {
      registry.registerClient(s);
    }

    registry.joinRoom(sender, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      userId: 'u1',
      role: 'member',
    });
    registry.joinRoom(peerSameWs, {
      workspaceId: 'ws_1',
      documentId: 'doc_2',
      userId: 'u2',
      role: 'member',
    });
    registry.joinRoom(peerOtherWs, {
      workspaceId: 'ws_2',
      documentId: 'doc_1',
      userId: 'u3',
      role: 'member',
    });

    registry.broadcastToWorkspace(
      'ws_1',
      { event: 'tree-update', workspaceId: 'ws_1', tree: [] },
      sender,
    );

    expect(sender.send).not.toHaveBeenCalled();
    expect(peerSameWs.send).toHaveBeenCalledTimes(1);
    expect(peerOtherWs.send).not.toHaveBeenCalled();
  });
});

describe('extractPayload', () => {
  it('merges nested data fields over top-level fields safely', () => {
    expect(
      extractPayload<{ workspaceId: string; documentId: string }>({
        workspaceId: 'ws_outer',
        data: { workspaceId: 'ws_inner', documentId: 'doc_1' },
      }),
    ).toEqual({
      workspaceId: 'ws_inner',
      documentId: 'doc_1',
      data: { workspaceId: 'ws_inner', documentId: 'doc_1' },
    });

    expect(extractPayload(null)).toEqual({});
  });
});
