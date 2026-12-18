import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getCurrentStorageAdapter,
  syncWorker,
} from "../../lib/storage/storage-provider";
import { useUserStore } from "../../store/use-user-store";
import { useWorkspaceStore } from "../../store/use-workspace-store";
import { AuthService } from "../auth-service";
import { workspaceService } from "../workspace-service";

vi.mock("../../lib/storage/storage-provider", () => {
  const adapter = {
    getWorkspaces: vi.fn().mockResolvedValue([]),
    saveWorkspace: vi.fn().mockResolvedValue(undefined),
    deleteWorkspace: vi.fn().mockResolvedValue(undefined),
    getWorkspaceTree: vi.fn().mockResolvedValue([]),
    saveWorkspaceTree: vi.fn().mockResolvedValue(undefined),
    getDocument: vi.fn().mockResolvedValue(null),
    saveDocument: vi.fn().mockResolvedValue(undefined),
    withRemoteContext: vi.fn(async (fn: () => Promise<unknown>) => fn()),
  };

  return {
    storage: adapter,
    getCurrentStorageAdapter: vi.fn(() => adapter),
    syncWorker: {
      syncNow: vi.fn().mockResolvedValue(undefined),
    },
  };
});

describe("AuthService", () => {
  let authService: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useUserStore.setState({
      token: null,
      userId: null,
      email: null,
      userName: null,
    });
    useWorkspaceStore.setState({
      workspaces: {},
      activeWorkspaceId: null,
      hasHydrated: true,
    });
    authService = new AuthService("http://localhost:3001");
  });

  it("uses server createdAt/updatedAt timestamps and preserves local icon on login", async () => {
    const existingCreatedAt = 1_700_000_000_000;
    const existingUpdatedAt = 1_700_000_500_000;
    const serverCreatedAt = "2026-01-01T00:00:00.000Z";
    const serverUpdatedAt = "2026-02-01T12:00:00.000Z";

    useWorkspaceStore.setState({
      workspaces: {
        ws_1: {
          id: "ws_1",
          name: "Old Name",
          icon: "🚀",
          createdAt: existingCreatedAt,
          updatedAt: existingUpdatedAt,
        },
      },
      activeWorkspaceId: "ws_1",
    });

    const registerSpy = vi
      .spyOn(useWorkspaceStore.getState(), "registerWorkspace")
      .mockResolvedValue(undefined);
    const setActiveSpy = vi
      .spyOn(useWorkspaceStore.getState(), "setActiveWorkspace")
      .mockResolvedValue(undefined);
    vi.spyOn(workspaceService, "getWorkspaces").mockResolvedValue([]);
    vi.spyOn(workspaceService, "getWorkspaceTree").mockResolvedValue([]);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { id: "user_1", email: "user@yaad.app" },
            accessToken: "jwt_123",
            defaultWorkspaceId: "ws_1",
            workspaces: [
              {
                id: "ws_1",
                name: "Server Name",
                role: "owner",
                createdAt: serverCreatedAt,
                updatedAt: serverUpdatedAt,
              },
            ],
          }),
      }),
    );

    await authService.login("user@yaad.app", "password123");

    expect(registerSpy).toHaveBeenCalledWith({
      id: "ws_1",
      name: "Server Name",
      icon: "🚀",
      role: "owner",
      createdAt: Date.parse(serverCreatedAt),
      updatedAt: Date.parse(serverUpdatedAt),
    });
    const adapter = getCurrentStorageAdapter() as unknown as {
      withRemoteContext: ReturnType<typeof vi.fn>;
    };
    expect(adapter.withRemoteContext).toHaveBeenCalledTimes(1);
    expect(setActiveSpy).toHaveBeenCalledWith("ws_1");
    expect(syncWorker.syncNow).toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it("preserves existing local timestamps when server omits createdAt/updatedAt", async () => {
    const existingCreatedAt = 1_650_000_000_000;
    const existingUpdatedAt = 1_660_000_000_000;

    useWorkspaceStore.setState({
      workspaces: {
        [DEFAULT_WORKSPACE]: {
          id: DEFAULT_WORKSPACE,
          name: "Personal Workspace",
          icon: "🏠",
          createdAt: existingCreatedAt,
          updatedAt: existingUpdatedAt,
        },
      },
      activeWorkspaceId: DEFAULT_WORKSPACE,
    });

    const registerSpy = vi
      .spyOn(useWorkspaceStore.getState(), "registerWorkspace")
      .mockResolvedValue(undefined);
    vi.spyOn(
      useWorkspaceStore.getState(),
      "setActiveWorkspace",
    ).mockResolvedValue(undefined);
    vi.spyOn(workspaceService, "getWorkspaces").mockResolvedValue([]);
    vi.spyOn(workspaceService, "getWorkspaceTree").mockResolvedValue([]);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { id: "user_1", email: "user@yaad.app" },
            accessToken: "jwt_123",
            defaultWorkspaceId: DEFAULT_WORKSPACE,
            workspaces: [
              {
                id: DEFAULT_WORKSPACE,
                name: "Personal Workspace",
                role: "owner",
              },
            ],
          }),
      }),
    );

    await authService.login("user@yaad.app", "password123");

    expect(registerSpy).toHaveBeenCalledWith({
      id: DEFAULT_WORKSPACE,
      name: "Personal Workspace",
      icon: "🏠",
      role: "owner",
      createdAt: existingCreatedAt,
      updatedAt: existingUpdatedAt,
    });

    vi.unstubAllGlobals();
  });

  it("defers setAuth until /workspaces resolves and registers remote workspace without local entry", async () => {
    const registerSpy = vi
      .spyOn(useWorkspaceStore.getState(), "registerWorkspace")
      .mockResolvedValue(undefined);
    const setActiveSpy = vi
      .spyOn(useWorkspaceStore.getState(), "setActiveWorkspace")
      .mockResolvedValue(undefined);
    vi.spyOn(workspaceService, "getWorkspaces").mockResolvedValue([]);
    vi.spyOn(workspaceService, "getWorkspaceTree").mockResolvedValue([]);

    let resolveWorkspacesJson!: (value: unknown) => void;
    const workspacesJsonPromise = new Promise((resolve) => {
      resolveWorkspacesJson = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              user: { id: "user_1", email: "user@yaad.app" },
              accessToken: "jwt_123",
              workspaces: [],
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => workspacesJsonPromise,
        }),
    );

    const loginPromise = authService.login("user@yaad.app", "password123");

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    // Token must NOT be published while /workspaces is still pending
    expect(useUserStore.getState().token).toBeNull();
    expect(syncWorker.syncNow).not.toHaveBeenCalled();

    resolveWorkspacesJson([
      {
        id: "ws_remote_1",
        name: "Team Workspace",
        role: "owner",
      },
    ]);

    await loginPromise;

    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "ws_remote_1",
        name: "Team Workspace",
        icon: "💼",
      }),
    );
    expect(setActiveSpy).toHaveBeenCalledWith("ws_remote_1");
    expect(useUserStore.getState().token).toBe("jwt_123");
    expect(syncWorker.syncNow).toHaveBeenCalledWith("ws_remote_1");

    vi.unstubAllGlobals();
  });

  it("ignores stale workspace sync results if logout is called while /workspaces is pending", async () => {
    const registerSpy = vi
      .spyOn(useWorkspaceStore.getState(), "registerWorkspace")
      .mockResolvedValue(undefined);
    const setActiveSpy = vi
      .spyOn(useWorkspaceStore.getState(), "setActiveWorkspace")
      .mockResolvedValue(undefined);

    let resolveWorkspacesJson!: (value: unknown) => void;
    const workspacesJsonPromise = new Promise((resolve) => {
      resolveWorkspacesJson = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              user: { id: "user_1", email: "user@yaad.app" },
              accessToken: "jwt_123",
              workspaces: [],
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => workspacesJsonPromise,
        }),
    );

    const loginPromise = authService.login("user@yaad.app", "password123");

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    authService.logout();

    resolveWorkspacesJson([
      {
        id: "ws_stale",
        name: "Stale Workspace",
        role: "owner",
      },
    ]);

    await loginPromise;

    expect(useUserStore.getState().token).toBeNull();
    expect(registerSpy).not.toHaveBeenCalled();
    expect(setActiveSpy).not.toHaveBeenCalled();
    expect(syncWorker.syncNow).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it("prevents an older slow login from overwriting a newer login's workspaces and token", async () => {
    const registerSpy = vi
      .spyOn(useWorkspaceStore.getState(), "registerWorkspace")
      .mockResolvedValue(undefined);
    const setActiveSpy = vi
      .spyOn(useWorkspaceStore.getState(), "setActiveWorkspace")
      .mockResolvedValue(undefined);
    vi.spyOn(workspaceService, "getWorkspaces").mockResolvedValue([]);
    vi.spyOn(workspaceService, "getWorkspaceTree").mockResolvedValue([]);

    let resolveUserAWorkspaces!: (value: unknown) => void;
    const userAWorkspacesPromise = new Promise((resolve) => {
      resolveUserAWorkspaces = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if (url.endsWith("/auth/login")) {
          const rawBody = typeof init?.body === "string" ? init.body : "{}";
          const body = JSON.parse(rawBody) as { email?: string };

          if (body.email === "a@yaad.app") {
            return Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  user: { id: "user_a", email: "a@yaad.app" },
                  accessToken: "jwt_a",
                  workspaces: [],
                }),
            });
          }

          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                user: { id: "user_b", email: "b@yaad.app" },
                accessToken: "jwt_b",
                defaultWorkspaceId: "ws_b",
                workspaces: [{ id: "ws_b", name: "User B WS", role: "owner" }],
              }),
          });
        }

        return Promise.resolve({
          ok: true,
          json: () => userAWorkspacesPromise,
        });
      }),
    );

    const loginAPromise = authService.login("a@yaad.app", "password123");

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    await authService.login("b@yaad.app", "password123");

    resolveUserAWorkspaces([{ id: "ws_a", name: "User A WS", role: "owner" }]);
    await loginAPromise;

    expect(useUserStore.getState().token).toBe("jwt_b");
    expect(useUserStore.getState().email).toBe("b@yaad.app");
    expect(registerSpy).toHaveBeenCalledTimes(1);
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: "ws_b" }),
    );
    expect(setActiveSpy).toHaveBeenCalledTimes(1);
    expect(setActiveSpy).toHaveBeenCalledWith("ws_b");
    expect(syncWorker.syncNow).toHaveBeenCalledTimes(1);
    expect(syncWorker.syncNow).toHaveBeenCalledWith("ws_b");

    vi.unstubAllGlobals();
  });
});
