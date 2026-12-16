import type { WebSocket } from 'ws';

export const WS_READY_OPEN = 1;

export interface ClientContext {
  workspaceId?: string;
  documentId?: string;
  userId?: string;
  role?: string;
  awarenessData?: unknown;
}

export interface JoinRoomPayload {
  workspaceId?: string;
  documentId?: string;
  token?: string;
  stateVector?: string;
}

export interface SyncUpdatePayload {
  workspaceId?: string;
  documentId?: string;
  update?: string;
}

export interface AwarenessUpdatePayload {
  workspaceId?: string;
  documentId?: string;
  awarenessData?: unknown;
}

export interface TreeUpdatePayload {
  workspaceId?: string;
  tree?: unknown;
}

/**
 * Normalizes NestJS WsAdapter payloads that may arrive wrapped in `{ data }`.
 */
export function extractPayload<T extends object>(rawData: unknown): Partial<T> {
  if (!rawData || typeof rawData !== 'object') {
    return {};
  }

  const record = rawData as Record<string, unknown>;

  if ('data' in record && record.data && typeof record.data === 'object') {
    return {
      ...record,
      ...(record.data as Record<string, unknown>),
    } as Partial<T>;
  }

  return record as Partial<T>;
}

/**
 * Serializes a gateway event with both top-level and nested `data` properties for client compatibility.
 */
export function serializeEnvelope(message: Record<string, unknown>): string {
  return JSON.stringify({
    ...message,
    data: message,
  });
}

/**
 * Sends a JSON payload if the socket is open.
 */
export function sendJson(
  client: WebSocket,
  payload: Record<string, unknown>,
): void {
  if (client.readyState === WS_READY_OPEN) {
    client.send(JSON.stringify(payload));
  }
}

/**
 * Sends a standardized error event to a WebSocket client.
 */
export function sendError(client: WebSocket, message: string): void {
  sendJson(client, { event: 'error', message });
}

/**
 * Sends an error event and closes the socket with the given WebSocket close code.
 */
export function rejectSocket(
  client: WebSocket,
  options: { code: number; reason: string; message: string },
): void {
  sendError(client, options.message);
  client.close(options.code, options.reason);
}
