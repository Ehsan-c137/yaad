import type { IworkspaceMemberService } from "@yaad/core/services/workspace-member-service";

import { renderHook, waitFor } from "@testing-library/react";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  emitLiveWorkspaceRoleChange,
  useWorkspacePermissions,
} from "../use-workspace-permissions";

describe("useWorkspacePermissions (Unit Test)", () => {
  beforeEach(() => {
    useUserStore.setState({
      userId: null,
      token: null,
    });
  });

  it("defaults to owner permissions when unauthenticated (offline/guest mode)", () => {
    const { result } = renderHook(() => useWorkspacePermissions("ws_custom"));

    expect(result.current.role).toBe("owner");
    expect(result.current.isReadOnly).toBe(false);
    expect(result.current.canEdit).toBe(true);
    expect(result.current.canManage).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it(`defaults to owner permissions for personal workspace ${DEFAULT_WORKSPACE} even if authenticated`, () => {
    useUserStore.setState({
      userId: "user_123",
      token: "jwt_token",
    });

    const { result } = renderHook(() =>
      useWorkspacePermissions(DEFAULT_WORKSPACE),
    );

    expect(result.current.role).toBe("owner");
    expect(result.current.isReadOnly).toBe(false);
  });

  it("detects viewer role and sets isReadOnly to true when user has viewer role", async () => {
    useUserStore.setState({
      userId: "user_viewer",
      token: "jwt_token",
    });

    const mockMemberService: IworkspaceMemberService = {
      getMembers: vi.fn().mockResolvedValue([
        {
          id: "m_1",
          userId: "user_viewer",
          email: "viewer@example.com",
          role: "viewer",
          createdAt: new Date(),
        },
      ]),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { result } = renderHook(() =>
      useWorkspacePermissions("ws_collab", {
        memberService: mockMemberService,
      }),
    );

    await waitFor(() => {
      expect(result.current.role).toBe("viewer");
      expect(result.current.isReadOnly).toBe(true);
      expect(result.current.canEdit).toBe(false);
      expect(result.current.canManage).toBe(false);
      expect(result.current.isLoading).toBe(false);
    });
  });

  it("detects member role and sets isReadOnly to false with canEdit true", async () => {
    useUserStore.setState({
      userId: "user_editor",
      token: "jwt_token",
    });

    const mockMemberService: IworkspaceMemberService = {
      getMembers: vi.fn().mockResolvedValue([
        {
          id: "m_2",
          userId: "user_editor",
          email: "editor@example.com",
          role: "member",
          createdAt: new Date(),
        },
      ]),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { result } = renderHook(() =>
      useWorkspacePermissions("ws_collab", {
        memberService: mockMemberService,
      }),
    );

    await waitFor(() => {
      expect(result.current.role).toBe("member");
      expect(result.current.isReadOnly).toBe(false);
      expect(result.current.canEdit).toBe(true);
      expect(result.current.canManage).toBe(false);
      expect(result.current.isLoading).toBe(false);
    });
  });

  it("updates permissions dynamically when emitLiveWorkspaceRoleChange is invoked", async () => {
    useUserStore.setState({
      userId: "user_editor",
      token: "jwt_token",
    });

    const mockMemberService: IworkspaceMemberService = {
      getMembers: vi.fn().mockResolvedValue([
        {
          id: "m_2",
          userId: "user_editor",
          email: "editor@example.com",
          role: "member",
          createdAt: new Date(),
        },
      ]),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { result } = renderHook(() =>
      useWorkspacePermissions("ws_collab", {
        memberService: mockMemberService,
      }),
    );

    await waitFor(() => {
      expect(result.current.role).toBe("member");
      expect(result.current.isReadOnly).toBe(false);
    });

    // Dynamically emit live role downgrade from 'member' to 'viewer'
    emitLiveWorkspaceRoleChange("ws_collab", "viewer");

    await waitFor(() => {
      expect(result.current.role).toBe("viewer");
      expect(result.current.isReadOnly).toBe(true);
      expect(result.current.canEdit).toBe(false);
    });
  });

  it("fails closed to viewer when authenticated and member lookup fails without cache", async () => {
    useUserStore.setState({
      userId: "user_unknown_offline",
      token: "jwt_token",
    });

    const mockMemberService: IworkspaceMemberService = {
      getMembers: vi.fn().mockRejectedValue(new Error("Network error")),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { result } = renderHook(() =>
      useWorkspacePermissions("ws_offline_unknown", {
        memberService: mockMemberService,
      }),
    );

    await waitFor(() => {
      expect(result.current.role).toBe("viewer");
      expect(result.current.isReadOnly).toBe(true);
      expect(result.current.canEdit).toBe(false);
      expect(result.current.canManage).toBe(false);
      expect(result.current.isLoading).toBe(false);
    });
  });

  it("preserves cached viewer role when subsequent member lookup fails offline", async () => {
    useUserStore.setState({
      userId: "user_cached_viewer",
      token: "jwt_token",
    });

    const onlineService: IworkspaceMemberService = {
      getMembers: vi.fn().mockResolvedValue([
        {
          id: "m_v",
          userId: "user_cached_viewer",
          email: "viewer@example.com",
          role: "viewer",
          createdAt: new Date(),
        },
      ]),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { unmount } = renderHook(() =>
      useWorkspacePermissions("ws_cached_offline", {
        memberService: onlineService,
      }),
    );

    await waitFor(() => {
      expect(onlineService.getMembers).toHaveBeenCalled();
    });
    unmount();

    const offlineService: IworkspaceMemberService = {
      getMembers: vi.fn().mockRejectedValue(new Error("Offline")),
      addMember: vi.fn(),
      removeMember: vi.fn(),
      joinWorkspace: vi.fn(),
    };

    const { result } = renderHook(() =>
      useWorkspacePermissions("ws_cached_offline", {
        memberService: offlineService,
      }),
    );

    await waitFor(() => {
      expect(result.current.role).toBe("viewer");
      expect(result.current.isReadOnly).toBe(true);
      expect(result.current.canEdit).toBe(false);
      expect(result.current.isLoading).toBe(false);
    });
  });
});
