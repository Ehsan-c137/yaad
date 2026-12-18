import type { CollabClient } from "@yaad/core/lib/crdt/collab-client";
import type { Y } from "@yaad/core/lib/crdt/yjs-converter";

import { getDefaultWsUrl } from "@yaad/core/constants/endpoints";
import { ROUTES } from "@yaad/core/constants/routes";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { workspaceService } from "@yaad/core/services/workspace-service";
import { getDocumentStore } from "@yaad/core/store/document/use-document-store";
import {
  onWorkspaceTreePersisted,
  useSidebarStore,
} from "@yaad/core/store/use-sidebar-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { emitLiveWorkspaceRoleChange } from "../workspace/use-workspace-permissions";

export interface CollabCursor {
  offset: number;
  selection?: {
    start: number;
    end: number;
  };
}

export interface CollabPeer {
  id: string;
  name: string;
  color: string;
  activeBlockId?: string;
  cursor?: CollabCursor;
}

export function useCollab(
  workspaceId: string | undefined,
  pageId: string | undefined,
) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<
    "connected" | "connecting" | "disconnected"
  >("disconnected");
  const [peers, setPeers] = useState<Map<string, CollabPeer>>(() => new Map());

  const clientRef = useRef<CollabClient | null>(null);
  const ydocRef = useRef<InstanceType<typeof Y.Doc> | null>(null);

  const token = useUserStore((s) => s.token);
  const userName = useUserStore((s) => s.userName) ?? "Anonymous";
  const userId = useUserStore((s) => s.userId) ?? "anon";
  const userColor = useUserStore((s) => s.userColor) || "#3B82F6";

  const userInfoRef = useRef({ id: userId, name: userName, color: userColor });

  useEffect(() => {
    userInfoRef.current = { id: userId, name: userName, color: userColor };
  }, [userId, userName, userColor]);

  useEffect(() => {
    if (!workspaceId || !pageId || !token) return;

    let isCancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const [{ CollabClient }, { documentJsonToYDoc, Y, yDocToDocumentJson }] =
        await Promise.all([
          import("@yaad/core/lib/crdt/collab-client"),
          import("@yaad/core/lib/crdt/yjs-converter"),
        ]);

      if (isCancelled) return;

      // 1. Initialize Y.Doc from local store state
      const store = getDocumentStore(pageId);
      const initialDoc = store.getState().currentDocument;
      const ydoc = new Y.Doc();
      ydocRef.current = ydoc;

      let isApplyingRemote = false;

      if (initialDoc) {
        documentJsonToYDoc(initialDoc, ydoc);
      }

      let lastDocJson = store.getState().currentDocument;

      // 2. Listen to remote Y.Doc updates and update local Zustand store
      const handleYDocUpdate = (_update: Uint8Array, origin: any) => {
        if (origin === "server") {
          const updatedJson = yDocToDocumentJson(ydoc);

          if (Object.keys(updatedJson.blocks).length > 0) {
            isApplyingRemote = true;

            try {
              const finalDoc = {
                ...updatedJson,
                id: pageId,
                rootBlockId: updatedJson.rootBlockId || "root",
              };
              lastDocJson = finalDoc;
              store.setState({
                currentDocument: finalDoc,
                _hasHydrated: true,
              });
            } finally {
              isApplyingRemote = false;
            }
          }
        }
      };

      ydoc.on("update", handleYDocUpdate);

      // 3. Listen to local Zustand store edits (user typing) and sync to Y.Doc
      const unsubscribeStore = store.subscribe((state) => {
        if (isApplyingRemote) return;
        if (state.currentDocument && state.currentDocument !== lastDocJson) {
          lastDocJson = state.currentDocument;
          documentJsonToYDoc(state.currentDocument, ydoc);
        }
      });

      // 4. Connect CollabClient
      const currentUser = userInfoRef.current;
      const client = new CollabClient({
        serverUrl: getDefaultWsUrl(),
        workspaceId,
        documentId: pageId,
        ydoc,
        token: token ?? undefined,
        onStatusChange: (newStatus) => {
          setStatus(newStatus);

          if (newStatus === "connected") {
            client.sendAwareness({
              user: userInfoRef.current,
            });
          }
        },
        onAwareness: (data) => {
          if (!data?.user?.id || data.user.id === userInfoRef.current.id)
            return;

          setPeers((prev) => {
            const next = new Map(prev);
            next.set(data.user.id, {
              id: data.user.id,
              name: data.user.name ?? "Collaborator",
              color: data.user.color ?? "#8B5CF6",
              activeBlockId: data.activeBlockId,
              cursor: data.cursor,
            });
            return next;
          });
        },
        onPeerLeave: (leavingUserId) => {
          setPeers((prev) => {
            const next = new Map(prev);
            next.delete(leavingUserId);
            return next;
          });
        },
        userId: currentUser.id,
        onMemberRoleUpdated: (newRole) => {
          if (workspaceId) {
            emitLiveWorkspaceRoleChange(workspaceId, newRole as any);
            const roleLabel = newRole === "viewer" ? t("viewer") : t("editor");
            toast.warning(t("roleChangedNotice", { role: roleLabel }));
          }
        },
        onMemberKicked: () => {
          toast.error(t("memberKickedNotice"));
          client.disconnect();

          if (typeof window !== "undefined") {
            window.location.replace(
              `/${ROUTES.workspace}/${DEFAULT_WORKSPACE}`,
            );
          }
        },
        onTreeUpdate: (tree: any) => {
          if (workspaceId && tree) {
            void (async () => {
              try {
                await workspaceService.saveWorkspaceTree(workspaceId, tree);
              } catch (e) {
                console.error("Failed to save remote tree:", e);
              }

              await useSidebarStore.getState().loadWorkspacePages(workspaceId);
            })();
          }
        },
      });

      clientRef.current = client;
      client.connect();

      // 5. Broadcast initial presence
      client.sendAwareness({
        user: currentUser,
      });

      // 6. Listen to local sidebar tree changes and broadcast over WebSocket
      const unsubTree = onWorkspaceTreePersisted((wsId, treeNodes) => {
        if (wsId === workspaceId) {
          client.sendTreeUpdate(treeNodes);
        }
      });

      cleanup = () => {
        unsubTree();
        unsubscribeStore();
        ydoc.off("update", handleYDocUpdate);
        client.disconnect();
        clientRef.current = null;
        ydocRef.current = null;
        setPeers(new Map());
      };
    })();

    return () => {
      isCancelled = true;
      cleanup?.();
    };

    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [workspaceId, pageId, token]);

  const broadcastFocus = useCallback((blockId: string | null) => {
    clientRef.current?.sendAwareness({
      user: userInfoRef.current,
      activeBlockId: blockId ?? undefined,
    });
  }, []);

  const broadcastCursor = useCallback(
    (
      cursor: {
        blockId: string;
        offset: number;
        selection?: { start: number; end: number };
      } | null,
    ) => {
      clientRef.current?.sendAwareness({
        user: userInfoRef.current,
        activeBlockId: cursor?.blockId ?? undefined,
        cursor: cursor
          ? {
              offset: cursor.offset,
              selection: cursor.selection,
            }
          : undefined,
      });
    },
    [],
  );

  const peersArray = useMemo(() => Array.from(peers.values()), [peers]);

  return useMemo(
    () => ({
      status,
      peers: peersArray,
      broadcastFocus,
      broadcastCursor,
    }),
    [status, peersArray, broadcastFocus, broadcastCursor],
  );
}
