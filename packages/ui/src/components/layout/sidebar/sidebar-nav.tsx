import { buttonVariants } from "@ui/button";
import { ROUTES } from "@yaad/core/constants/routes";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import {
  Calendar,
  FileText,
  MessageCircle,
  Network,
  NotebookPen,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";

import { SearchBox } from "@/components/search/search-command";
import { Link } from "@/components/ui/link";
import { useSidebarToggle } from "@/hooks/sidebar/use-sidebar-toggle";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isFirefox } from "@/lib/browser";
import { cn } from "@/lib/utils";

export function SidebarNav() {
  const { t } = useTranslation("sidebar");
  const { pathname } = useLocation();
  const activeWorkspaceId = useWorkspaceStore(
    (store) => store.activeWorkspaceId,
  );
  const isSidebarOpen = useSidebarStore((store) => store.isSidebarOpen);
  const isMobile = useMediaQuery("(max-width: 767px)");
  const toggleSidebar = useSidebarToggle();
  const totalUnread = useChatStore((store) =>
    store.conversations.reduce((sum, conv) => sum + conv.unreadCount, 0),
  );

  if (!activeWorkspaceId) return null;

  const handleRouteClick = () => {
    if (isMobile && useSidebarStore.getState().isSidebarOpen) {
      toggleSidebar();
    }
  };

  const isGraphActive =
    Boolean(activeWorkspaceId) &&
    pathname === `/workspace/${activeWorkspaceId}/graph`;
  const isTrashActive =
    Boolean(activeWorkspaceId) &&
    pathname === `/workspace/${activeWorkspaceId}/trash`;
  const isCalendarActive =
    pathname === "/calendar" ||
    (Boolean(activeWorkspaceId) &&
      pathname === `/workspace/${activeWorkspaceId}/calendar`);
  const isChatActive =
    pathname === "/chat" ||
    (Boolean(activeWorkspaceId) &&
      pathname === `/workspace/${activeWorkspaceId}/chat`);
  const isMarkdownActive =
    pathname === `/${ROUTES.markdown}` ||
    (Boolean(activeWorkspaceId) &&
      (pathname === `/workspace/${activeWorkspaceId}/${ROUTES.markdown}` ||
        pathname.startsWith(
          `/workspace/${activeWorkspaceId}/${ROUTES.markdown}/`,
        )));
  const isNotesActive =
    Boolean(activeWorkspaceId) &&
    !isGraphActive &&
    !isTrashActive &&
    !isCalendarActive &&
    !isChatActive &&
    !isMarkdownActive;

  return (
    <div className="flex items-center justify-between px-1 pt-1.5 pb-0.5">
      <div className="flex items-center gap-1">
        <Link
          href={`/workspace/${activeWorkspaceId}`}
          aria-label={t("pages") || "Pages"}
          title={t("pages") || "Pages"}
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            isNotesActive && "bg-muted text-foreground",
          )}
        >
          <FileText className="size-4" strokeWidth={1.5} />
        </Link>
        <Link
          href={`/workspace/${activeWorkspaceId}/${ROUTES.markdown}`}
          aria-label={t("markdownNotes") || "Markdown"}
          title={t("markdownNotes") || "Markdown"}
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            isMarkdownActive && "bg-muted text-foreground",
          )}
        >
          <NotebookPen className="size-4" strokeWidth={1.5} />
        </Link>
        <Link
          href={`/workspace/${activeWorkspaceId}/graph`}
          aria-label={t("graphView")}
          title={t("graphView")}
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            isGraphActive && "bg-muted text-foreground",
          )}
        >
          <Network className="size-4" strokeWidth={1.5} />
        </Link>
        <Link
          href={`/workspace/${activeWorkspaceId}/trash`}
          aria-label={t("goToTrash")}
          title={t("trashPage")}
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            isTrashActive && "bg-muted text-foreground",
          )}
        >
          <Trash2 className="size-4" strokeWidth={1.5} />
        </Link>
        <Link
          href={`/workspace/${activeWorkspaceId}/calendar`}
          aria-label="Calendar"
          title="Calendar"
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            isCalendarActive && "bg-muted text-foreground",
          )}
        >
          <Calendar className="size-4" strokeWidth={1.5} />
        </Link>
        <Link
          href={`/workspace/${activeWorkspaceId}/chat`}
          aria-label="Chat"
          title="Chat"
          onClick={handleRouteClick}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "relative",
            isChatActive && "bg-muted text-foreground",
          )}
        >
          <MessageCircle className="size-4" strokeWidth={1.5} />
          {totalUnread > 0 ? (
            <span className="absolute top-1 right-1 size-2 rounded-full bg-primary" />
          ) : null}
        </Link>
        <SearchBox
          triggerClassName={
            isSidebarOpen && !isFirefox() ? "sidebar-search-button" : undefined
          }
        />
      </div>
    </div>
  );
}
