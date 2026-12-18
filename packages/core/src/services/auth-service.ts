import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";

import type { WorkspaceRole } from "../types/workspace";

import { getDefaultApiBaseUrl } from "../constants/endpoints.js";
import { toTimestampMs } from "../lib/date-formatter";
import { useUserStore } from "../store/use-user-store";

export interface AuthWorkspace {
  id: string;
  name: string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
  };
  accessToken: string;
  defaultWorkspaceId?: string;
  workspaces?: AuthWorkspace[];
}

export interface IauthService {
  register: (
    email: string,
    password: string,
    name?: string,
  ) => Promise<AuthResponse>;
  login: (email: string, password: string) => Promise<AuthResponse>;
  logout: () => void;
  getToken: () => string | null;
}

interface AuthSessionPayload {
  token: string;
  userId: string;
  email: string;
  name?: string;
}

export class AuthService implements IauthService {
  private readonly explicitBaseUrl?: string;
  private authEpoch = 0;
  private pendingWorkspaceAbort: AbortController | null = null;

  constructor(baseUrl?: string) {
    this.explicitBaseUrl = baseUrl;
  }

  private getBaseUrl(): string {
    return this.explicitBaseUrl ?? getDefaultApiBaseUrl();
  }

  private beginAuthAttempt(): number {
    this.authEpoch += 1;

    if (this.pendingWorkspaceAbort) {
      this.pendingWorkspaceAbort.abort();
      this.pendingWorkspaceAbort = null;
    }

    return this.authEpoch;
  }

  private isCurrentEpoch(epoch: number): boolean {
    return this.authEpoch === epoch;
  }

  async register(
    email: string,
    password: string,
    name?: string,
  ): Promise<AuthResponse> {
    const epoch = this.beginAuthAttempt();
    const res = await fetch(`${this.getBaseUrl()}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message ?? "Registration failed");
    }

    const data: AuthResponse = await res.json();

    if (!this.isCurrentEpoch(epoch)) {
      return data;
    }

    await this.syncUserWorkspaces(data, epoch, {
      token: data.accessToken,
      userId: data.user.id,
      email: data.user.email,
      name,
    });

    return data;
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    const epoch = this.beginAuthAttempt();
    const res = await fetch(`${this.getBaseUrl()}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message ?? "Login failed");
    }

    const data: AuthResponse = await res.json();

    if (!this.isCurrentEpoch(epoch)) {
      return data;
    }

    await this.syncUserWorkspaces(data, epoch, {
      token: data.accessToken,
      userId: data.user.id,
      email: data.user.email,
    });

    return data;
  }

  private async syncUserWorkspaces(
    data: AuthResponse,
    epoch: number,
    authPayload: AuthSessionPayload,
  ): Promise<void> {
    let targetWs: string | undefined;

    try {
      let wsList = data.workspaces;

      if (!wsList || wsList.length === 0) {
        const token = data.accessToken;
        const controller = new AbortController();
        this.pendingWorkspaceAbort = controller;

        try {
          const res = await fetch(`${this.getBaseUrl()}/workspaces`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          });

          if (!this.isCurrentEpoch(epoch)) return;

          if (res.ok) {
            wsList = await res.json();
          }
        } finally {
          if (this.pendingWorkspaceAbort === controller) {
            this.pendingWorkspaceAbort = null;
          }
        }

        if (!this.isCurrentEpoch(epoch)) return;
      }

      if (wsList && wsList.length > 0) {
        const { useWorkspaceStore } =
          await import("../store/use-workspace-store");
        const { workspaceService } = await import("./workspace-service");
        const { getCurrentStorageAdapter, storage } =
          await import("../lib/storage/storage-provider");

        if (!this.isCurrentEpoch(epoch)) return;

        const existingLocalWorkspaces = await workspaceService
          .getWorkspaces()
          .catch(() => []);

        if (!this.isCurrentEpoch(epoch)) return;

        const existingLocalMap = new Map(
          existingLocalWorkspaces.map((w) => [w.id, w]),
        );

        const registerRemoteWorkspaces = async () => {
          for (const ws of wsList) {
            if (!this.isCurrentEpoch(epoch)) return;

            const store = useWorkspaceStore.getState();
            const existing =
              store.workspaces[ws.id] ?? existingLocalMap.get(ws.id);
            const fallbackIcon = ws.id === DEFAULT_WORKSPACE ? "🏠" : "💼";
            const now = Date.now();

            await store.registerWorkspace({
              id: ws.id,
              name: ws.name,
              icon: existing?.icon || fallbackIcon,
              ...(ws.role ? { role: ws.role as WorkspaceRole } : {}),
              createdAt:
                toTimestampMs(ws.createdAt) ?? existing?.createdAt ?? now,
              updatedAt:
                toTimestampMs(ws.updatedAt) ?? existing?.updatedAt ?? now,
            });
          }
        };

        const adapter = getCurrentStorageAdapter();

        if (adapter && "withRemoteContext" in adapter) {
          await (
            adapter as {
              withRemoteContext: <T>(fn: () => Promise<T>) => Promise<T>;
            }
          ).withRemoteContext(registerRemoteWorkspaces);
        } else {
          await registerRemoteWorkspaces();
        }

        if (!this.isCurrentEpoch(epoch)) return;

        const currentActive = useWorkspaceStore.getState().activeWorkspaceId;
        targetWs =
          currentActive &&
          wsList.some((w: { id: string }) => w.id === currentActive)
            ? currentActive
            : wsList.some((w: { id: string }) => w.id === DEFAULT_WORKSPACE)
              ? DEFAULT_WORKSPACE
              : (data.defaultWorkspaceId ?? wsList[0].id);
        await useWorkspaceStore.getState().setActiveWorkspace(targetWs);

        if (!this.isCurrentEpoch(epoch)) return;

        // Reconcile pre-login local pages so they are pushed to the user's remote account
        try {
          const localTree = await workspaceService.getWorkspaceTree(targetWs);

          if (!this.isCurrentEpoch(epoch)) return;

          if (localTree && localTree.length > 0) {
            await workspaceService.saveWorkspaceTree(targetWs, localTree);

            for (const node of localTree) {
              if (!this.isCurrentEpoch(epoch)) return;

              const doc = await storage.getDocument(node.id);

              if (doc && this.isCurrentEpoch(epoch)) {
                await storage.saveDocument(doc);
              }
            }
          }
        } catch (e) {
          console.warn(
            "[AuthService] Error enqueuing local pages on login:",
            e,
          );
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      console.warn("[AuthService] Error syncing user workspaces:", err);
    }

    if (!this.isCurrentEpoch(epoch)) {
      return;
    }

    // Commit auth token only after remote workspaces are registered and active
    useUserStore.getState().setAuth(authPayload);

    try {
      const { syncWorker } = await import("../lib/storage/storage-provider");

      if (!this.isCurrentEpoch(epoch)) {
        return;
      }

      await syncWorker.syncNow(targetWs);
    } catch (err) {
      console.warn("[AuthService] Error triggering sync worker:", err);
    }
  }

  logout(): void {
    this.beginAuthAttempt();
    useUserStore.getState().clearAuth();
  }

  getToken(): string | null {
    return useUserStore.getState().token;
  }
}

export const authService = new AuthService();
