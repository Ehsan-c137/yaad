import type { WorkspaceMember, WorkspaceRole } from "../types/workspace";

import { getDefaultApiBaseUrl } from "../constants/endpoints.js";
import { useUserStore } from "../store/use-user-store";

export interface AddMemberPayload {
  email: string;
  role?: WorkspaceRole;
}

export interface WorkspaceInviteLinkResponse {
  inviteToken: string;
  role: Exclude<WorkspaceRole, "owner">;
  expiresAt: string;
}

export interface IworkspaceMemberService {
  getMembers: (workspaceId: string) => Promise<WorkspaceMember[]>;
  addMember: (
    workspaceId: string,
    payload: AddMemberPayload,
  ) => Promise<WorkspaceMember>;
  removeMember: (workspaceId: string, memberUserId: string) => Promise<void>;
  joinWorkspace: (
    workspaceId: string,
    inviteToken?: string,
  ) => Promise<WorkspaceMember & { workspaceName?: string }>;
  createInvite?: (
    workspaceId: string,
    role?: Exclude<WorkspaceRole, "owner">,
  ) => Promise<WorkspaceInviteLinkResponse>;
}

export function createWorkspaceMemberService(
  baseUrl?: string,
  getToken: () => string | null = () => useUserStore.getState().token,
  fetchFn: typeof fetch = globalThis.fetch,
): IworkspaceMemberService {
  const resolveBaseUrl = () => baseUrl ?? getDefaultApiBaseUrl();

  const getHeaders = () => {
    const token = getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
  };

  return {
    async getMembers(workspaceId: string): Promise<WorkspaceMember[]> {
      const res = await fetchFn(
        `${resolveBaseUrl()}/workspaces/${workspaceId}/members`,
        {
          headers: getHeaders(),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || "Failed to fetch members");
      }

      return res.json();
    },

    async addMember(
      workspaceId: string,
      payload: AddMemberPayload,
    ): Promise<WorkspaceMember> {
      const res = await fetchFn(
        `${resolveBaseUrl()}/workspaces/${workspaceId}/members`,
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify(payload),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || "Failed to add member");
      }

      return res.json();
    },

    async removeMember(
      workspaceId: string,
      memberUserId: string,
    ): Promise<void> {
      const res = await fetchFn(
        `${resolveBaseUrl()}/workspaces/${workspaceId}/members/${memberUserId}`,
        {
          method: "DELETE",
          headers: getHeaders(),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || "Failed to remove member");
      }
    },

    async joinWorkspace(
      workspaceId: string,
      inviteToken?: string,
    ): Promise<WorkspaceMember & { workspaceName?: string }> {
      const res = await fetchFn(
        `${resolveBaseUrl()}/workspaces/${workspaceId}/join`,
        {
          method: "POST",
          headers: getHeaders(),
          ...(inviteToken ? { body: JSON.stringify({ inviteToken }) } : {}),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || "Failed to join workspace");
      }

      return res.json();
    },

    async createInvite(
      workspaceId: string,
      role: Exclude<WorkspaceRole, "owner"> = "member",
    ): Promise<WorkspaceInviteLinkResponse> {
      const res = await fetchFn(
        `${resolveBaseUrl()}/workspaces/${workspaceId}/invite`,
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ role }),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || "Failed to create invite link");
      }

      return res.json();
    },
  };
}

export const workspaceMemberService = createWorkspaceMemberService();
