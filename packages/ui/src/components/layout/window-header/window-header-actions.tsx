/* eslint-disable @typescript-eslint/no-misused-promises, @typescript-eslint/strict-void-return */
"use client";

import { Button } from "@ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ui/dropdown-menu";
import { ROUTES } from "@yaad/core/constants/routes";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useTabStore } from "@yaad/core/store/use-tab-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { MoreHorizontal, Plus, XSquare } from "lucide-react";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { ActionHeaderBar } from "./action-header-bar";

export function WindowHeaderActions() {
  const { t } = useTranslation("sidebar");
  const navigate = useNavigate();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const closeAllTabs = useTabStore((s) => s.closeAllTabs);

  const handleCreateNewTab = useCallback(() => {
    const workspaceId = useWorkspaceStore.getState().activeWorkspaceId;
    if (!workspaceId) return;

    const newPageId = useSidebarStore.getState().createPage(null);

    if (newPageId) {
      useTabStore.getState().openTab({
        pageId: newPageId,
        workspaceId,
        title: "Untitled",
      });
      void navigate(`/${ROUTES.workspace}/${workspaceId}/${newPageId}`);
    }
  }, [navigate]);

  const handleCloseAllTabs = useCallback(() => {
    if (activeWorkspaceId) {
      closeAllTabs(activeWorkspaceId, { push: (href) => navigate(href) });
    }
  }, [activeWorkspaceId, closeAllTabs, navigate]);

  return (
    <div className="flex shrink-0 items-center gap-1 ps-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("windowOptions")}
              data-tauri-no-drag-region="true"
              className="size-7 rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground dark:hover:bg-white/6 [app-region:no-drag]"
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-48 text-xs">
          <DropdownMenuItem onClick={handleCloseAllTabs}>
            <XSquare className="size-3.5 text-muted-foreground" />
            <span>{t("closeAllTabs")}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleCreateNewTab}>
            <Plus className="size-3.5 text-muted-foreground" />
            <span>{t("newDocumentTab")}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ActionHeaderBar />
    </div>
  );
}
