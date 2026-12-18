import 'reflect-metadata';
import { DEFAULT_WORKSPACE } from '@yaad/core/constants/workspace.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CollabConnectionRegistry } from './collab-connection.registry.js';
import { CollabGateway } from './collab.gateway.js';

describe('CollabGateway', () => {
  let gateway: CollabGateway;
  let registry: CollabConnectionRegistry;
  let mockRoomManager: any;

  beforeEach(() => {
    mockRoomManager = {
      acquireRoom: vi.fn().mockResolvedValue(undefined),
      releaseRoom: vi.fn(),
      applyUpdate: vi.fn().mockResolvedValue(undefined),
      getDiffUpdate: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    };
    registry = new CollabConnectionRegistry();
    gateway = new CollabGateway(mockRoomManager, undefined, registry);
  });

  it('handles client connection and joins room', async () => {
    const mockSocket: any = {
      send: vi.fn(),
      readyState: 1, // OPEN
    };

    gateway.handleConnection(mockSocket);

    await gateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      stateVector: Buffer.from([0]).toString('base64'),
    });

    expect(mockRoomManager.acquireRoom).toHaveBeenCalledWith('ws_1', 'doc_1');
    expect(mockRoomManager.getDiffUpdate).toHaveBeenCalledWith(
      'ws_1',
      'doc_1',
      expect.any(Buffer),
    );
    expect(mockSocket.send).toHaveBeenCalledTimes(1);

    const sentMessage = JSON.parse(mockSocket.send.mock.calls[0][0]);
    expect(sentMessage.event).toBe('sync-step-2');
    expect(sentMessage.documentId).toBe('doc_1');
  });

  it('broadcasts sync-update to other room peers without echoing to sender', async () => {
    const senderSocket: any = { send: vi.fn(), readyState: 1 };
    const peerSocket: any = { send: vi.fn(), readyState: 1 };

    gateway.handleConnection(senderSocket);
    gateway.handleConnection(peerSocket);

    await gateway.handleJoinRoom(senderSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
    });
    await gateway.handleJoinRoom(peerSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
    });

    // Sender sends an update
    await gateway.handleSyncUpdate(senderSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      update: Buffer.from([10, 20]).toString('base64'),
    });

    expect(mockRoomManager.applyUpdate).toHaveBeenCalledWith(
      'ws_1',
      'doc_1',
      expect.any(Buffer),
    );

    // Peer receives the update, sender does not
    expect(peerSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('"event":"sync-update"'),
    );
    // Sender should only have the initial sync-step-2 message, no echoed sync-update
    expect(senderSocket.send).toHaveBeenCalledTimes(1);
  });

  it('cleans up subscribers and releases room on client disconnect', async () => {
    const mockSocket: any = { send: vi.fn(), readyState: 1 };
    const peerSocket: any = { send: vi.fn(), readyState: 1 };

    gateway.handleConnection(mockSocket);
    gateway.handleConnection(peerSocket);

    await gateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
    });
    await gateway.handleJoinRoom(peerSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
    });

    gateway.handleDisconnect(mockSocket);

    expect(mockRoomManager.releaseRoom).toHaveBeenCalledWith('ws_1', 'doc_1');
    expect(peerSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('"event":"peer-leave"'),
    );
  });

  it('notifies client when their workspace role is updated in real time', async () => {
    const mockSocket: any = { send: vi.fn(), readyState: 1 };
    gateway.handleConnection(mockSocket);

    await gateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_live',
      documentId: 'doc_1',
    });
    // Associate user context
    registry.getContext(mockSocket)!.userId = 'user_target';

    gateway.notifyMemberRoleUpdated('ws_live', 'user_target', 'viewer');

    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('"event":"member-role-updated"'),
    );
    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('"role":"viewer"'),
    );
  });

  it('notifies and disconnects client when they are removed from workspace', async () => {
    const mockSocket: any = { send: vi.fn(), close: vi.fn(), readyState: 1 };
    gateway.handleConnection(mockSocket);

    await gateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_live',
      documentId: 'doc_1',
    });
    // Associate user context
    registry.getContext(mockSocket)!.userId = 'user_kicked';

    gateway.notifyMemberRemoved('ws_live', 'user_kicked');

    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('"event":"member-kicked"'),
    );
    expect(mockSocket.close).toHaveBeenCalledWith(
      4003,
      'Removed from workspace',
    );
  });

  it('rejects connection without token when authService is present for shared workspace', async () => {
    const mockAuthService: any = {
      verifyToken: vi.fn(),
      isUserMemberOfWorkspace: vi.fn(),
      getUserRole: vi.fn(),
    };
    const secureGateway = new CollabGateway(mockRoomManager, mockAuthService);
    const mockSocket: any = { send: vi.fn(), close: vi.fn(), readyState: 1 };

    secureGateway.handleConnection(mockSocket);

    await secureGateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_shared_team',
      documentId: 'doc_1',
    });

    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('Unauthorized: authentication token required'),
    );
    expect(mockSocket.close).toHaveBeenCalledWith(4001, 'Unauthorized');
  });

  it('blocks viewers from broadcasting sync-update edits', async () => {
    const mockSocket: any = { send: vi.fn(), readyState: 1 };
    gateway.handleConnection(mockSocket);

    await gateway.handleJoinRoom(mockSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
    });

    // Set role to viewer
    registry.getContext(mockSocket)!.role = 'viewer';

    await gateway.handleSyncUpdate(mockSocket, {
      workspaceId: 'ws_1',
      documentId: 'doc_1',
      update: Buffer.from([10]).toString('base64'),
    });

    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining(
        'Forbidden: read-only members (viewers) cannot send document edits',
      ),
    );
    expect(mockRoomManager.applyUpdate).not.toHaveBeenCalled();
  });

  it(`rejects unauthenticated join-room even for ${DEFAULT_WORKSPACE} when authService is present`, async () => {
    const mockAuthService: any = {
      verifyToken: vi.fn(),
      isUserMemberOfWorkspace: vi.fn(),
      getUserRole: vi.fn(),
    };
    const secureGateway = new CollabGateway(mockRoomManager, mockAuthService);
    const mockSocket: any = { send: vi.fn(), close: vi.fn(), readyState: 1 };

    secureGateway.handleConnection(mockSocket);

    await secureGateway.handleJoinRoom(mockSocket, {
      workspaceId: DEFAULT_WORKSPACE,
      documentId: 'doc_1',
    });

    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('Unauthorized: authentication token required'),
    );
    expect(mockSocket.close).toHaveBeenCalledWith(4001, 'Unauthorized');
    expect(mockRoomManager.acquireRoom).not.toHaveBeenCalled();
  });

  it('rejects sync-update and tree-update from sockets that have not joined the target room', async () => {
    const mockSocket: any = { send: vi.fn(), readyState: 1 };
    gateway.handleConnection(mockSocket);

    await gateway.handleSyncUpdate(mockSocket, {
      workspaceId: 'ws_other',
      documentId: 'doc_secret',
      update: Buffer.from([1, 2]).toString('base64'),
    });

    gateway.handleTreeUpdate(mockSocket, {
      workspaceId: 'ws_other',
      tree: [{ id: 'p1' }],
    });

    expect(mockRoomManager.applyUpdate).not.toHaveBeenCalled();
    expect(mockSocket.send).toHaveBeenCalledTimes(2);
    expect(mockSocket.send).toHaveBeenCalledWith(
      expect.stringContaining('Unauthorized: join room before sending updates'),
    );
  });
});
