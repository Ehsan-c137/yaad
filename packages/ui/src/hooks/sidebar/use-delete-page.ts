import { ROUTES } from "@yaad/core/constants/routes";
import { documentService } from "@yaad/core/services/document-service";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { useCallback } from "react";
import { useNavigate } from "react-router";

export function useDeletePage(pageId: string) {
  const navigate = useNavigate();

  return useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();

      await documentService.deletePageAndSubTree(pageId);

      const activePageId = useSidebarStore.getState().activePageId;
      const workspaceId = useWorkspaceStore.getState().activeWorkspaceId;

      if (activePageId === pageId && workspaceId) {
        void navigate(`/${ROUTES.workspace}/${workspaceId}`);
      }
    },
    [navigate, pageId],
  );
}
