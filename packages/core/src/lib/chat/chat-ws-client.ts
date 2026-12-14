import type { ChatWsClientEvent, ChatWsServerEvent } from "../../types/chat.js";

export type ChatConnectionStatus = "connected" | "connecting" | "disconnected";

export interface ChatWsClientOptions {
  serverUrl: string;
  token: string;
  onEvent: (event: ChatWsServerEvent) => void;
  onStatusChange?: (status: ChatConnectionStatus) => void;
  onReconnected?: () => void;
  WebSocketClass?: typeof WebSocket;
}

export interface ChatWsClient {
  connect: () => void;
  disconnect: () => void;
  isConnected: () => boolean;
  sendMessage: (
    conversationId: string,
    clientMessageId: string,
    body: string,
  ) => boolean;
  sendMarkRead: (conversationId: string, lastReadMessageId: string) => boolean;
}

const BASE_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 15_000;
const RECONNECT_JITTER_MS = 400;
const HEARTBEAT_INTERVAL_MS = 25_000;
const WS_READY_CONNECTING = 0;
const WS_READY_OPEN = 1;
const AUTH_REJECTED_CLOSE_CODE = 4001;

/** Computes bounded exponential backoff with jitter for reconnect attempts. */
export function calculateReconnectDelayMs(
  attempt: number,
  randomValue = Math.random(),
): number {
  const exp = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * 2 ** attempt);
  const jitter = Math.floor(randomValue * RECONNECT_JITTER_MS);
  return exp + jitter;
}

export function parseServerEvent(rawData: unknown): ChatWsServerEvent | null {
  if (typeof rawData !== "string") return null;

  try {
    return JSON.parse(rawData) as ChatWsServerEvent;
  } catch {
    return null;
  }
}

export function createChatWsClient(options: ChatWsClientOptions): ChatWsClient {
  const { serverUrl, token, onEvent, onStatusChange, onReconnected } = options;
  const webSocketCtor =
    options.WebSocketClass ??
    (typeof WebSocket !== "undefined" ? WebSocket : null);

  let ws: WebSocket | null = null;
  let isDestroyed = false;
  let isAuthenticated = false;
  let hasAuthenticatedOnce = false;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const sendRaw = (payload: ChatWsClientEvent): boolean => {
    if (ws?.readyState !== WS_READY_OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  };

  const startHeartbeat = () => {
    heartbeatTimer = setInterval(() => {
      if (ws?.readyState === WS_READY_OPEN) {
        sendRaw({ event: "ping" });
      }
    }, HEARTBEAT_INTERVAL_MS);
  };

  const isConnected = (): boolean =>
    ws?.readyState === WS_READY_OPEN && isAuthenticated;

  const scheduleReconnect = () => {
    if (isDestroyed || reconnectTimer) return;

    const delayMs = calculateReconnectDelayMs(reconnectAttempts);
    reconnectAttempts += 1;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delayMs);
  };

  function connect(): void {
    if (isDestroyed || !webSocketCtor) return;
    if (
      ws?.readyState === WS_READY_CONNECTING ||
      ws?.readyState === WS_READY_OPEN
    ) {
      return;
    }

    clearTimers();
    isAuthenticated = false;
    onStatusChange?.("connecting");

    const socket = new webSocketCtor(serverUrl);
    ws = socket;

    socket.onopen = () => {
      if (isDestroyed || ws !== socket) return;
      sendRaw({ event: "auth", data: { token } });
      startHeartbeat();
    };

    socket.onmessage = (msgEvent) => {
      if (isDestroyed || ws !== socket) return;

      const parsed = parseServerEvent(msgEvent.data);
      if (!parsed) return;

      if (parsed.event === "auth:ok") {
        const isReconnect = hasAuthenticatedOnce;
        isAuthenticated = true;
        hasAuthenticatedOnce = true;
        reconnectAttempts = 0;
        onStatusChange?.("connected");

        if (isReconnect) {
          onReconnected?.();
        }
      }

      onEvent(parsed);
    };

    socket.onclose = (closeEvent) => {
      if (ws !== socket) return;
      clearTimers();
      ws = null;
      isAuthenticated = false;
      onStatusChange?.("disconnected");

      if (closeEvent.code === AUTH_REJECTED_CLOSE_CODE || isDestroyed) {
        return;
      }

      scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose handles reconnect cleanly
    };
  }

  const disconnect = (): void => {
    isDestroyed = true;
    clearTimers();

    if (ws) {
      ws.close();
      ws = null;
    }

    isAuthenticated = false;
    onStatusChange?.("disconnected");
  };

  const sendMessage = (
    conversationId: string,
    clientMessageId: string,
    body: string,
  ): boolean => {
    if (!isConnected()) return false;

    return sendRaw({
      event: "message:send",
      data: { conversationId, clientMessageId, body },
    });
  };

  const sendMarkRead = (
    conversationId: string,
    lastReadMessageId: string,
  ): boolean => {
    if (!isConnected()) return false;

    return sendRaw({
      event: "message:read",
      data: { conversationId, lastReadMessageId },
    });
  };

  return {
    connect,
    disconnect,
    isConnected,
    sendMessage,
    sendMarkRead,
  };
}
