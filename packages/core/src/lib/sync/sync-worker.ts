import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";

import type { SyncService } from "../../services/sync-service";
import type { StorageAdapter } from "../storage/types";
import type { OutboxQueue } from "./outbox-queue";
import type { SyncOutboxAdapter } from "./sync-outbox-storage-adapter";
import type { ISyncWorker, SyncStatus } from "./types";

import { syncService } from "../../services/sync-service";
import { getExistingDocumentStore } from "../../store/document/store-registry";
import { useUserStore } from "../../store/use-user-store";
import { outboxQueue } from "./outbox-queue";

export interface SyncWorkerOptions {
  queue?: OutboxQueue;
  client?: SyncService;
  intervalMs?: number;
  onTreeUpdated?: (workspaceId: string) => Promise<void> | void;
}

export class SyncWorker implements ISyncWorker {
  private status: SyncStatus = "idle";
  private timer: any = null;
  private isSyncing = false;
  private activeSyncPromise: Promise<void> | null = null;
  private pendingSyncTarget: string | null | undefined = undefined;
  private listeners = new Set<(status: SyncStatus) => void>();
  private readonly queue: OutboxQueue;
  private readonly client: SyncService;
  private readonly intervalMs: number;
  private readonly onTreeUpdated?: (
    workspaceId: string,
  ) => Promise<void> | void;

  constructor(
    private readonly getAdapter: () => StorageAdapter,
    options: SyncWorkerOptions = {},
  ) {
    this.queue = options.queue ?? outboxQueue;
    this.client = options.client ?? syncService;
    this.intervalMs = options.intervalMs ?? 15000;
    this.onTreeUpdated = options.onTreeUpdated;
  }

  subscribeStatus(listener: (status: SyncStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);

    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(status: SyncStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.listeners.forEach((fn) => fn(status));
    }
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  start(): void {
    if (this.timer) return;

    if (typeof window !== "undefined") {
      window.addEventListener("online", this.handleOnline);
      window.addEventListener("offline", this.handleOffline);
    }

    this.timer = setInterval(() => {
      this.syncNow().catch((err) => {
        console.warn("[SyncWorker] Periodic sync failed:", err);
      });
    }, this.intervalMs);

    // Initial sync attempt
    this.syncNow().catch((err) => {
      console.warn("[SyncWorker] Initial sync failed:", err);
    });
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.handleOnline);
      window.removeEventListener("offline", this.handleOffline);
    }

    this.setStatus("idle");
  }

  private handleOnline = (): void => {
    this.syncNow().catch((err) => {
      console.warn("[SyncWorker] Sync after reconnect failed:", err);
    });
  };
  private handleOffline = (): void => {
    this.setStatus("offline");
  };
  private reconciledWorkspaces = new Set<string>();

  private async reconcileLocalTreeIfNeeded(workspaceId: string): Promise<void> {
    if (this.reconciledWorkspaces.has(workspaceId)) return;

    try {
      const adapter = this.getAdapter();
      const localTree = await adapter.getWorkspaceTree(workspaceId);

      if (localTree && localTree.length > 0) {
        const size = await this.queue.size();

        if (size === 0) {
          // Local has pages that may not have been pushed to the server yet.
          // Enqueue tree and document snapshots to ensure remote backup.
          await adapter.saveWorkspaceTree(workspaceId, localTree);

          for (const node of localTree) {
            const doc = await adapter.getDocument(node.id);

            if (doc) {
              await adapter.saveDocument(doc);
            }
          }
        }
      }

      this.reconciledWorkspaces.add(workspaceId);
    } catch (e) {
      console.warn("[SyncWorker] Error reconciling local tree:", e);
    }
  }

  /**
   * Performs an immediate two-step sync cycle: flush local outbox (Push), then fetch remote changes (Pull).
   * Overlapping calls are coalesced so a requested workspace sync is never silently dropped.
   */
  async syncNow(workspaceId?: string): Promise<void> {
    if (this.activeSyncPromise) {
      if (workspaceId !== undefined) {
        this.pendingSyncTarget = workspaceId;
      } else if (this.pendingSyncTarget === undefined) {
        this.pendingSyncTarget = null;
      }

      return this.activeSyncPromise;
    }

    this.activeSyncPromise = this.runSyncLoop(workspaceId).finally(() => {
      this.activeSyncPromise = null;
    });

    return this.activeSyncPromise;
  }

  private async runSyncLoop(initialWorkspaceId?: string): Promise<void> {
    let nextWorkspaceId: string | undefined = initialWorkspaceId;

    while (true) {
      await this.executeSyncPass(nextWorkspaceId);

      if (this.pendingSyncTarget === undefined) {
        break;
      }

      nextWorkspaceId = this.pendingSyncTarget ?? undefined;
      this.pendingSyncTarget = undefined;
    }
  }

  private async executeSyncPass(workspaceId?: string): Promise<void> {
    let targetWorkspaceId = workspaceId;

    if (!targetWorkspaceId) {
      try {
        const { useWorkspaceStore } =
          await import("../../store/use-workspace-store");
        targetWorkspaceId =
          useWorkspaceStore.getState().activeWorkspaceId ?? DEFAULT_WORKSPACE;
      } catch {
        targetWorkspaceId = DEFAULT_WORKSPACE;
      }
    }

    const { token } = useUserStore.getState();

    if (!token) {
      // Unauthenticated / local guest mode: no server sync needed
      this.setStatus("idle");
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.setStatus("offline");
      return;
    }

    if (this.isSyncing) return;
    this.isSyncing = true;
    this.setStatus("syncing");

    try {
      await this.reconcileLocalTreeIfNeeded(targetWorkspaceId);
      await this.pushPendingMutations();
      await this.pullRemoteChanges(targetWorkspaceId);
      this.setStatus("idle");
    } catch (err: any) {
      console.warn("[SyncWorker] Sync error:", err);
      this.setStatus("error");
    } finally {
      this.isSyncing = false;
    }
  }

  private async pushPendingMutations(): Promise<void> {
    const pending = await this.queue.peek(100);
    if (!pending.length) return;

    // Group mutations by workspaceId to avoid head-of-line blocking
    const byWorkspace = new Map<string, typeof pending>();

    for (const item of pending) {
      const list = byWorkspace.get(item.workspaceId) ?? [];
      list.push(item);
      byWorkspace.set(item.workspaceId, list);
    }

    const clientId = this.queue.getClientId();

    for (const [wsId, mutations] of byWorkspace.entries()) {
      const batch = mutations.map((item) => ({
        clientMutationId: item.id,
        entityType: item.entityType,
        entityId: item.entityId,
        operation: item.operation,
        payload: item.payload,
        timestamp: item.timestamp,
      }));

      try {
        const result = await this.client.push(wsId, clientId, batch);

        if (result.acceptedMutationIds?.length) {
          await this.queue.dequeue(result.acceptedMutationIds);
        }

        if (typeof result.lastServerVersion === "number") {
          const currentKnown = await this.queue.getLastSyncedVersion(wsId);

          if (result.lastServerVersion > currentKnown) {
            await this.queue.setLastSyncedVersion(
              wsId,
              result.lastServerVersion,
            );
          }
        }
      } catch (err) {
        console.warn(`[SyncWorker] Push failed for workspace ${wsId}:`, err);
      }
    }
  }

  private async pullRemoteChanges(workspaceId: string): Promise<void> {
    const sinceVersion = await this.queue.getLastSyncedVersion(workspaceId);
    const result = await this.client.pull(workspaceId, sinceVersion);

    if (!result.changes || result.changes.length === 0) {
      return;
    }

    const adapter = this.getAdapter();
    const myClientId = this.queue.getClientId();

    const applyFn = async () => {
      let treeUpdated = false;

      for (const change of result.changes) {
        // Skip changes originated by this device
        if (
          change.clientMutationId &&
          change.clientMutationId.startsWith(myClientId)
        ) {
          continue;
        }

        if (change.entityType === "workspace_tree" && change.patch) {
          await adapter.saveWorkspaceTree(workspaceId, change.patch);
          treeUpdated = true;
        } else if (change.entityType === "document" && change.patch) {
          if (change.operation === "delete") {
            await adapter.deleteDocument(change.entityId);
            const existingStore = getExistingDocumentStore(change.entityId);

            if (existingStore) {
              existingStore.setState({
                currentDocument: null,
                _hasHydrated: true,
              });
            }
          } else {
            await adapter.saveDocument(change.patch);
            const existingStore = getExistingDocumentStore(change.entityId);

            if (existingStore) {
              existingStore.setState({
                currentDocument: change.patch,
                _hasHydrated: true,
              });
            }
          }

          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("yaad:sync:document-updated", {
                detail: {
                  pageId: change.entityId,
                  patch: change.patch,
                  operation: change.operation,
                },
              }),
            );
          }
        } else if (change.entityType === "calendar_event") {
          if (change.operation === "delete") {
            await adapter.deleteCalendarEvent?.(change.entityId);
          } else if (change.patch) {
            await adapter.saveCalendarEvent?.(change.patch);
          }

          try {
            const { useCalendarStore } =
              await import("../../store/calendar/use-calendar-store");

            if (change.operation === "delete") {
              useCalendarStore
                .getState()
                .deleteEvent(change.entityId, { skipPersistence: true });
            } else if (change.patch) {
              useCalendarStore.getState().upsertEventFromRemote?.(change.patch);
            }
          } catch {
            // Calendar store not loaded yet
          }

          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("yaad:sync:calendar-event-updated", {
                detail: {
                  eventId: change.entityId,
                  patch: change.patch,
                  operation: change.operation,
                },
              }),
            );
          }
        } else if (change.entityType === "calendar_category") {
          if (change.operation === "delete") {
            await adapter.deleteCalendarCategory?.(change.entityId);
          } else if (change.patch) {
            await adapter.saveCalendarCategory?.(change.patch);
          }

          try {
            const { useCalendarStore } =
              await import("../../store/calendar/use-calendar-store");

            if (change.operation === "delete") {
              useCalendarStore
                .getState()
                .deleteCategory(change.entityId, { skipPersistence: true });
            } else if (change.patch) {
              useCalendarStore
                .getState()
                .upsertCategoryFromRemote?.(change.patch);
            }
          } catch {
            // Calendar store not loaded yet
          }

          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("yaad:sync:calendar-category-updated", {
                detail: {
                  categoryId: change.entityId,
                  patch: change.patch,
                  operation: change.operation,
                },
              }),
            );
          }
        } else if (change.entityType === "markdown_note") {
          if (change.operation === "delete") {
            await adapter.deleteMarkdownNote?.(change.entityId);
          } else if (change.patch) {
            await adapter.saveMarkdownNote?.(change.patch);
          }

          try {
            const { useMarkdownStore } =
              await import("../../store/use-markdown-store");

            if (change.operation === "delete") {
              useMarkdownStore.getState().removeNoteFromRemote(change.entityId);
            } else if (change.patch) {
              useMarkdownStore.getState().upsertNoteFromRemote(change.patch);
            }
          } catch {
            // Markdown store not loaded yet
          }

          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("yaad:sync:markdown-note-updated", {
                detail: {
                  noteId: change.entityId,
                  patch: change.patch,
                  operation: change.operation,
                },
              }),
            );
          }
        }
      }

      if (treeUpdated) {
        if (this.onTreeUpdated) {
          try {
            await this.onTreeUpdated(workspaceId);
          } catch {
            // Callback execution error caught
          }
        }

        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("yaad:sync:tree-updated", {
              detail: { workspaceId },
            }),
          );

          if (typeof BroadcastChannel !== "undefined") {
            try {
              const channel = new BroadcastChannel("yaad-sync-channel");
              channel.postMessage({ type: "tree-updated", workspaceId });
              channel.close();
            } catch (err) {
              console.warn(
                "[SyncWorker] Could not broadcast tree update:",
                err,
              );
            }
          }
        }
      }
    };

    // If adapter is SyncOutboxStorageAdapter, execute in remote context so changes don't re-enqueue
    if ("withRemoteContext" in adapter) {
      await (adapter as SyncOutboxAdapter).withRemoteContext(applyFn);
    } else {
      await applyFn();
    }

    if (typeof result.latestVersion === "number") {
      await this.queue.setLastSyncedVersion(workspaceId, result.latestVersion);
    }
  }
}
