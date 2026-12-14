import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calculateReconnectDelayMs,
  createChatWsClient,
  parseServerEvent,
} from "../chat-ws-client.js";

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public readonly url: string) {
    MockWebSocket.instances.push(this);
  }

  send(payload: string) {
    this.sent.push(payload);
  }

  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000 });
  }

  emitOpen() {
    this.readyState = 1;
    this.onopen?.();
  }

  emitMessage(data: unknown) {
    this.onmessage?.({ data });
  }

  emitClose(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

describe("calculateReconnectDelayMs", () => {
  it("computes bounded exponential backoff with jitter", () => {
    expect(calculateReconnectDelayMs(0, 0)).toBe(1000);
    expect(calculateReconnectDelayMs(1, 0.5)).toBe(2200);
    expect(calculateReconnectDelayMs(2, 0.999)).toBe(4399);
    expect(calculateReconnectDelayMs(10, 0)).toBe(15_000);
  });
});

describe("parseServerEvent", () => {
  it("returns null for non-string or invalid JSON payloads", () => {
    expect(parseServerEvent(123)).toBeNull();
    expect(parseServerEvent(new Uint8Array([1, 2]))).toBeNull();
    expect(parseServerEvent("{invalid")).toBeNull();
  });

  it("parses valid JSON server events", () => {
    expect(
      parseServerEvent(
        JSON.stringify({ event: "auth:ok", data: { userId: "u1" } }),
      ),
    ).toEqual({ event: "auth:ok", data: { userId: "u1" } });
  });
});

describe("createChatWsClient", () => {
  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("authenticates on open, updates status, and sends messages once authenticated", () => {
    const onEvent = vi.fn();
    const onStatusChange = vi.fn();
    const onReconnected = vi.fn();

    const client = createChatWsClient({
      serverUrl: "ws://localhost:3000/chat",
      token: "tok_123",
      onEvent: (event) => {
        onEvent(event);
      },
      onStatusChange: (status) => {
        onStatusChange(status);
      },
      onReconnected: () => {
        onReconnected();
      },
      WebSocketClass: MockWebSocket as unknown as typeof WebSocket,
    });

    client.connect();
    expect(onStatusChange).toHaveBeenCalledWith("connecting");
    expect(client.isConnected()).toBe(false);
    expect(client.sendMessage("c1", "cm1", "hello")).toBe(false);

    const ws = MockWebSocket.instances[0];
    ws.emitOpen();
    expect(ws.sent).toEqual([
      JSON.stringify({ event: "auth", data: { token: "tok_123" } }),
    ]);
    expect(client.isConnected()).toBe(false);

    ws.emitMessage(
      JSON.stringify({ event: "auth:ok", data: { userId: "u1" } }),
    );
    expect(client.isConnected()).toBe(true);
    expect(onStatusChange).toHaveBeenCalledWith("connected");
    expect(onReconnected).not.toHaveBeenCalled();
    expect(onEvent).toHaveBeenCalledWith({
      event: "auth:ok",
      data: { userId: "u1" },
    });

    expect(client.sendMessage("c1", "cm1", "hello")).toBe(true);
    expect(client.sendMarkRead("c1", "m1")).toBe(true);
    expect(ws.sent.slice(1)).toEqual([
      JSON.stringify({
        event: "message:send",
        data: { conversationId: "c1", clientMessageId: "cm1", body: "hello" },
      }),
      JSON.stringify({
        event: "message:read",
        data: { conversationId: "c1", lastReadMessageId: "m1" },
      }),
    ]);

    vi.advanceTimersByTime(25_000);
    expect(ws.sent.at(-1)).toBe(JSON.stringify({ event: "ping" }));
  });

  it("reconnects on unexpected close and invokes onReconnected on subsequent auth:ok", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const onStatusChange = vi.fn();
    const onReconnected = vi.fn();

    const client = createChatWsClient({
      serverUrl: "ws://localhost:3000/chat",
      token: "tok_123",
      onEvent: () => {},
      onStatusChange: (status) => {
        onStatusChange(status);
      },
      onReconnected: () => {
        onReconnected();
      },
      WebSocketClass: MockWebSocket as unknown as typeof WebSocket,
    });

    client.connect();
    const first = MockWebSocket.instances[0];
    first.emitOpen();
    first.emitMessage(
      JSON.stringify({ event: "auth:ok", data: { userId: "u1" } }),
    );
    first.emitClose(1006);

    expect(client.isConnected()).toBe(false);
    expect(onStatusChange).toHaveBeenCalledWith("disconnected");

    vi.advanceTimersByTime(1000);
    expect(MockWebSocket.instances).toHaveLength(2);

    const second = MockWebSocket.instances[1];
    second.emitOpen();
    second.emitMessage(
      JSON.stringify({ event: "auth:ok", data: { userId: "u1" } }),
    );
    expect(onReconnected).toHaveBeenCalledTimes(1);
  });

  it("does not reconnect on close code 4001 or after disconnect", () => {
    const client = createChatWsClient({
      serverUrl: "ws://localhost:3000/chat",
      token: "tok_123",
      onEvent: () => {},
      WebSocketClass: MockWebSocket as unknown as typeof WebSocket,
    });

    client.connect();
    MockWebSocket.instances[0].emitClose(4001);
    vi.advanceTimersByTime(30_000);
    expect(MockWebSocket.instances).toHaveLength(1);

    client.connect();
    expect(MockWebSocket.instances).toHaveLength(2);
    client.disconnect();
    vi.advanceTimersByTime(30_000);
    expect(MockWebSocket.instances).toHaveLength(2);
    client.connect();
    expect(MockWebSocket.instances).toHaveLength(2);
  });
});
