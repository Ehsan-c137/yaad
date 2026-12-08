import type { IWorkspaceMemberService } from "@yaad/core/services/workspace-member-service";
import type { WorkspaceMember } from "@yaad/core/types/workspace";

import { workspaceMemberService } from "@yaad/core/services/workspace-member-service";

interface CacheEntry {
  data: WorkspaceMember[];
  expiresAt: number;
}

const CACHE_TTL_MS = 10_000;
const inFlightByService = new WeakMap<
  IWorkspaceMemberService,
  Map<string, Promise<WorkspaceMember[]>>
>();
const cacheByService = new WeakMap<
  IWorkspaceMemberService,
  Map<string, CacheEntry>
>();

/**
 * Deduplicates concurrent `getMembers` calls and caches resolved results for
 * the shared `workspaceMemberService` singleton.
 */
export function fetchWorkspaceMembersDeduped(
  workspaceId: string,
  memberService: IWorkspaceMemberService = workspaceMemberService,
): Promise<WorkspaceMember[]> {
  if (memberService === workspaceMemberService) {
    const cached = cacheByService.get(memberService)?.get(workspaceId);

    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.data);
    }
  }

  let serviceInFlight = inFlightByService.get(memberService);

  if (!serviceInFlight) {
    serviceInFlight = new Map();
    inFlightByService.set(memberService, serviceInFlight);
  }

  const existing = serviceInFlight.get(workspaceId);

  if (existing) {
    return existing;
  }

  const request = memberService
    .getMembers(workspaceId)
    .then((members) => {
      if (memberService === workspaceMemberService) {
        let serviceCache = cacheByService.get(memberService);

        if (!serviceCache) {
          serviceCache = new Map();
          cacheByService.set(memberService, serviceCache);
        }

        serviceCache.set(workspaceId, {
          data: members,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
      }

      return members;
    })
    .finally(() => {
      serviceInFlight.delete(workspaceId);
    });

  serviceInFlight.set(workspaceId, request);
  return request;
}

export function invalidateWorkspaceMembersCache(
  workspaceId: string,
  memberService: IWorkspaceMemberService = workspaceMemberService,
): void {
  cacheByService.get(memberService)?.delete(workspaceId);
}
