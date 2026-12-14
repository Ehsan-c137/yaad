import type {
  ChatSocketCallbacks,
  ChatSocketClientLike,
  ChatSocketSession,
  ChatStoreDeps,
} from "./types.js";

export function createChatSocketSession(
  deps: Pick<ChatStoreDeps, "createWsClient" | "getWsUrl">,
): ChatSocketSession {
  let client: ChatSocketClientLike | null = null;
  let connectedToken: string | null = null;

  return {
    connect: (token: string, callbacks: ChatSocketCallbacks) => {
      if (client && connectedToken === token) {
        client.connect();
        return;
      }

      if (client) {
        client.disconnect();
      }

      connectedToken = token;
      client = deps.createWsClient({
        serverUrl: deps.getWsUrl(),
        token,
        onEvent: callbacks.onEvent,
        onStatusChange: callbacks.onStatusChange,
        onReconnected: callbacks.onReconnected,
      });
      client.connect();
    },

    disconnect: () => {
      if (client) {
        client.disconnect();
        client = null;
      }

      connectedToken = null;
    },

    sendMessage: (conversationId, clientMessageId, body) =>
      Boolean(client?.sendMessage(conversationId, clientMessageId, body)),

    sendMarkRead: (conversationId, lastReadMessageId) =>
      Boolean(client?.sendMarkRead(conversationId, lastReadMessageId)),
  };
}
