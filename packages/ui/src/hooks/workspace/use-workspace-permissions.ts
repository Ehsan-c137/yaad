import type { IworkspaceMemberService } from "@yaad/core/services/workspace-member-service";
import type {
  WorkspacePermissions,
  WorkspaceRole,
} from "@yaad/core/types/workspace";

import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { evaluateWorkspacePermissions } from "@yaad/core/lib/workspace/workspace-permissions";
import { workspaceMemberService } from "@yaad/core/services/workspace-member-service";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { useEffect, useState } from "react";

import {
  fetchWorkspaceMembersDeduped,
  invalidateWorkspaceMembersCache,
} from "@/lib/workspace-members-cache";

export interface UseWorkspacePermissionsOptions {
  memberService?: IworkspaceMemberService;
}

export interface WorkspacePermissionsState extends WorkspacePermissions {
  isLoading: boolean;
}

const DEFAULT_OWNER_PERMISSIONS: WorkspacePermissionsState = {
  ...evaluateWorkspacePermissions("owner"),
  isLoading: false,
};

const ROLE_CACHE_STORAGE_KEY = "yaad:workspace-roles";
const memoryRoleCache = new Map<string, WorkspaceRole>();

function isValidWorkspaceRole(value: unknown): value is WorkspaceRole {
  return value === "owner" || value === "member" || value === "viewer";
}

function getRoleCacheKey(userId: string, workspaceId: string): string {
  return `${userId}:${workspaceId}`;
}

function getCachedWorkspaceRole(
  userId: string,
  workspaceId: string,
): WorkspaceRole | null {
  const key = getRoleCacheKey(userId, workspaceId);
  const inMemory = memoryRoleCache.get(key);

  if (inMemory) return inMemory;

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(ROLE_CACHE_STORAGE_KEY);

      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const stored = parsed?.[key];

        if (isValidWorkspaceRole(stored)) {
          memoryRoleCache.set(key, stored);
          return stored;
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }

  const wsRole =
    useWorkspaceStore.getState?.()?.workspaces?.[workspaceId]?.role;
  return isValidWorkspaceRole(wsRole) ? wsRole : null;
}

function setCachedWorkspaceRole(
  userId: string,
  workspaceId: string,
  role: WorkspaceRole,
): void {
  const key = getRoleCacheKey(userId, workspaceId);
  memoryRoleCache.set(key, role);

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(ROLE_CACHE_STORAGE_KEY);
      const parsed: Record<string, WorkspaceRole> = raw
        ? (JSON.parse(raw) as Record<string, WorkspaceRole>)
        : {};
      parsed[key] = role;
      window.localStorage.setItem(
        ROLE_CACHE_STORAGE_KEY,
        JSON.stringify(parsed),
      );
    } catch {
      // Ignore storage write errors
    }
  }
}

type LiveRoleListener = (workspaceId: string, role: WorkspaceRole) => void;

const liveRoleListeners = new Set<LiveRoleListener>();

export function emitLiveWorkspaceRoleChange(
  workspaceId: string,
  role: WorkspaceRole,
): void {
  invalidateWorkspaceMembersCache(workspaceId);

  const currentUserId = useUserStore.getState().userId;

  if (currentUserId) {
    setCachedWorkspaceRole(currentUserId, workspaceId, role);
  }

  liveRoleListeners.forEach((fn) => {
    try {
      fn(workspaceId, role);
    } catch (err) {
      console.error("Error in live role change listener:", err);
    }
  });
}

export function onLiveWorkspaceRoleChange(
  listener: LiveRoleListener,
): () => void {
  liveRoleListeners.add(listener);

  return () => {
    liveRoleListeners.delete(listener);
  };
}

export function useWorkspacePermissions(
  workspaceId?: string | null,
  options?: UseWorkspacePermissionsOptions,
): WorkspacePermissionsState {
  const currentUserId = useUserStore((s) => s.userId);
  const token = useUserStore((s) => s.token);
  const memberService = options?.memberService ?? workspaceMemberService;

  const [permissionsState, setPermissionsState] =
    useState<WorkspacePermissionsState>(DEFAULT_OWNER_PERMISSIONS);

  useEffect(() => {
    if (
      !workspaceId ||
      workspaceId === DEFAULT_WORKSPACE ||
      !token ||
      !currentUserId
    ) {
      setPermissionsState(DEFAULT_OWNER_PERMISSIONS);
      return;
    }

    let isMounted = true;
    const cachedRole = getCachedWorkspaceRole(currentUserId, workspaceId);
    const fallbackRole: WorkspaceRole = cachedRole ?? "viewer";

    setPermissionsState({
      ...evaluateWorkspacePermissions(fallbackRole),
      isLoading: true,
    });

    fetchWorkspaceMembersDeduped(workspaceId, memberService)
      .then((members) => {
        if (!isMounted) return;

        const currentMember = members.find((m) => m.userId === currentUserId);
        const role: WorkspaceRole = currentMember
          ? currentMember.role
          : "viewer";

        if (currentMember) {
          setCachedWorkspaceRole(currentUserId, workspaceId, role);
        }

        setPermissionsState({
          ...evaluateWorkspacePermissions(role),
          isLoading: false,
        });
      })
      .catch(() => {
        if (!isMounted) return;
        // Preserve cached role offline; fail-closed to viewer if role is unknown
        setPermissionsState({
          ...evaluateWorkspacePermissions(fallbackRole),
          isLoading: false,
        });
      });

    return () => {
      isMounted = false;
    };
  }, [workspaceId, currentUserId, token, memberService]);

  // Listen for live role updates emitted via WebSockets
  useEffect(() => {
    if (!workspaceId) return;

    return onLiveWorkspaceRoleChange((wsId, newRole) => {
      if (wsId === workspaceId) {
        setPermissionsState({
          ...evaluateWorkspacePermissions(newRole),
          isLoading: false,
        });
      }
    });
  }, [workspaceId]);

  return permissionsState;
}
