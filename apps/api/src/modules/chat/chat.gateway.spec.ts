import 'reflect-metadata';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatGateway } from './chat.gateway.js';

describe('ChatGateway', () => {
  let gateway: ChatGateway;
  let mockChatService: any;
  let mockAuthService: any;

  beforeEach(() => {
    mockChatService = {
      sendMessage: vi.fn(),
      markRead: vi.fn(),
    };
    mockAuthService = {
      verifyToken: vi.fn(),
    };
    gateway = new ChatGateway(mockChatService, mockAuthService);
  });

  const makeSocket = () => ({
    send: vi.fn(),
    close: vi.fn(),
    readyState: 1,
  });

  it('authenticates socket with valid JWT token and emits auth:ok', async () => {
    const socket: any = makeSocket();
    mockAuthService.verifyToken.mockResolvedValue({
      sub: 'user_1',
      email: 'alice@yaad.app',
    });

    await gateway.handleAuth(socket, { token: 'valid-jwt' });

    expect(mockAuthService.verifyToken).toHaveBeenCalledWith('valid-jwt');
    expect(socket.send).toHaveBeenCalledWith(
      JSON.stringify({ event: 'auth:ok', data: { userId: 'user_1' } }),
    );
  });

  it('rejects invalid token on auth and closes socket with 4001', async () => {
    const socket: any = makeSocket();
    mockAuthService.verifyToken.mockRejectedValue(new Error('invalid'));

    await gateway.handleAuth(socket, { token: 'bad-jwt' });

    expect(socket.close).toHaveBeenCalledWith(4001, 'Unauthorized');
    expect(socket.send).toHaveBeenCalledWith(
      expect.stringContaining('"code":"UNAUTHORIZED"'),
    );
  });

  it('rejects unauthenticated message:send and closes socket', async () => {
    const socket: any = makeSocket();

    await gateway.handleSendMessage(socket, {
      conversationId: 'conv_1',
      clientMessageId: 'c_1',
      body: 'hi',
    });

    expect(mockChatService.sendMessage).not.toHaveBeenCalled();
    expect(socket.close).toHaveBeenCalledWith(4001, 'Unauthorized');
  });

  it('acknowledges sender and delivers message:new to participants and other tabs', async () => {
    const senderTab1: any = makeSocket();
    const senderTab2: any = makeSocket();
    const peerSocket: any = makeSocket();

    mockAuthService.verifyToken
      .mockResolvedValueOnce({ sub: 'user_1', email: 'alice@yaad.app' })
      .mockResolvedValueOnce({ sub: 'user_1', email: 'alice@yaad.app' })
      .mockResolvedValueOnce({ sub: 'user_2', email: 'bob@yaad.app' });

    await gateway.handleAuth(senderTab1, { token: 't1' });
    await gateway.handleAuth(senderTab2, { token: 't1' });
    await gateway.handleAuth(peerSocket, { token: 't2' });

    const savedMessage = {
      id: 'msg_1',
      conversationId: 'conv_1',
      senderId: 'user_1',
      senderEmail: 'alice@yaad.app',
      clientMessageId: 'client_1',
      body: 'Hello Bob!',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'sent' as const,
    };

    mockChatService.sendMessage.mockResolvedValue({
      message: savedMessage,
      participantUserIds: ['user_1', 'user_2'],
      isDuplicate: false,
    });

    await gateway.handleSendMessage(senderTab1, {
      conversationId: 'conv_1',
      clientMessageId: 'client_1',
      body: 'Hello Bob!',
    });

    expect(senderTab1.send).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'message:ack',
        data: { clientMessageId: 'client_1', message: savedMessage },
      }),
    );
    expect(senderTab2.send).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'message:new',
        data: { message: savedMessage },
      }),
    );
    expect(peerSocket.send).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'message:new',
        data: { message: savedMessage },
      }),
    );
    // Sending tab gets ack, not duplicate message:new
    expect(senderTab1.send).not.toHaveBeenCalledWith(
      expect.stringContaining('"event":"message:new"'),
    );
  });

  it('broadcasts read:updated to all conversation participants', async () => {
    const user1Socket: any = makeSocket();
    const user2Socket: any = makeSocket();

    mockAuthService.verifyToken
      .mockResolvedValueOnce({ sub: 'user_1', email: 'a@yaad.app' })
      .mockResolvedValueOnce({ sub: 'user_2', email: 'b@yaad.app' });

    await gateway.handleAuth(user1Socket, { token: 't1' });
    await gateway.handleAuth(user2Socket, { token: 't2' });

    const readAt = new Date().toISOString();
    mockChatService.markRead.mockResolvedValue({
      conversationId: 'conv_1',
      userId: 'user_2',
      lastReadMessageId: 'msg_9',
      lastReadAt: readAt,
      participantUserIds: ['user_1', 'user_2'],
    });

    await gateway.handleMarkRead(user2Socket, {
      conversationId: 'conv_1',
      lastReadMessageId: 'msg_9',
    });

    const expected = JSON.stringify({
      event: 'read:updated',
      data: {
        conversationId: 'conv_1',
        userId: 'user_2',
        lastReadMessageId: 'msg_9',
        lastReadAt: readAt,
      },
    });
    expect(user1Socket.send).toHaveBeenCalledWith(expected);
    expect(user2Socket.send).toHaveBeenCalledWith(expected);
  });

  it('closes unauthenticated sockets after auth timeout', () => {
    vi.useFakeTimers();

    try {
      const socket: any = makeSocket();
      gateway.handleConnection(socket);

      vi.advanceTimersByTime(5000);

      expect(socket.close).toHaveBeenCalledWith(4001, 'Unauthorized');
      expect(socket.send).toHaveBeenCalledWith(
        expect.stringContaining('Authentication timeout'),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
