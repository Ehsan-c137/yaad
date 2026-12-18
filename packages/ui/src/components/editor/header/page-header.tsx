import { Button } from "@ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ui/dropdown-menu";
import { ROUTES } from "@yaad/core/constants/routes";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import {
  Bookmark,
  BookmarkCheck,
  Eye,
  ImageIcon,
  MoreHorizontal,
  Network,
  Share2,
  Trash2,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import { EditableContent } from "@/components/editor/block/editable-content";
import { useMobileHeaderSlot } from "@/components/layout/window-header/mobile-header-slot";
import { Link } from "@/components/ui/link";
import { useEditorPageIdContext } from "@/context/use-editor-context";
import { useEditorPermissions } from "@/context/use-editor-permissions";
import { useDocumentStore } from "@/hooks/editor/use-document-store-ui";
import { cn } from "@/lib/utils";

import type { SidePeekHeaderActions } from "./cover/page-header-cover";

import { BookmarkButton } from "./bookmark-button";
import { CollabPresence } from "./collab-presence";
import { PageHeaderCover } from "./cover/page-header-cover";
import { PageIcon } from "./icon/page-icon";
import { PageHeaderTags } from "./page-header-tags";
import { SyncStatusIndicator } from "./sync-status-indicator";

const ShareModal = lazy(() =>
  import("@/components/workspace/share-modal").then((m) => ({
    default: m.ShareModal,
  })),
);

export function PageHeader({
  sidePeekActions,
}: {
  sidePeekActions?: SidePeekHeaderActions;
} = {}) {
  const { t } = useTranslation(["common", "editor"]);
  const { isReadOnly } = useEditorPermissions();
  const { workspaceId = DEFAULT_WORKSPACE, pageId: routePageId } = useParams<{
    workspaceId: string;
    pageId: string;
  }>();
  const contextPageId = useEditorPageIdContext();
  const pageId = contextPageId || routePageId;
  const workspace = useWorkspaceStore((state) => state.workspaces[workspaceId]);
  const isBookmarked = useSidebarStore((state) =>
    pageId ? state.pages[pageId]?.isBookmarked : false,
  );
  const toggleBookmarked = useSidebarStore((state) => state.toggleBookmarked);
  const token = useUserStore((state) => state.token);
  const isLoggedIn = Boolean(token);
  const coverImage = useDocumentStore(
    (state) => state.currentDocument?.coverImage,
  );
  const removeCoverImage = useDocumentStore((store) => store.removeCoverImage);
  const hasCover = Boolean(coverImage);

  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isCoverModalOpen, setIsCoverModalOpen] = useState(false);
  const { slotElement } = useMobileHeaderSlot();
  const shouldPortalMobileActions = Boolean(slotElement && !sidePeekActions);

  const graphHref = `/${ROUTES.workspace}/${encodeURI(workspaceId)}/${encodeURI(pageId ?? "")}/graph`;

  const mobileTopBarActions = shouldPortalMobileActions && (
    <>
      {isReadOnly && (
        <span
          className="flex size-7 items-center justify-center rounded-md text-amber-600 select-none dark:text-amber-400"
          title={t(
            "common:viewOnlyDesc",
            "You have read-only access to this workspace.",
          )}
          aria-label={t("common:viewOnly", "View only")}
        >
          <Eye className="size-3.5" />
        </span>
      )}
      {isLoggedIn && (
        <>
          <SyncStatusIndicator compact />
          <CollabPresence compact />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setIsShareOpen(true)}
            title={t("common:share")}
            aria-label={t("common:share")}
            className="size-7 rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground dark:hover:bg-white/6"
          >
            <Share2 className="size-3.5" />
          </Button>
        </>
      )}
      <BookmarkButton
        size="icon-xs"
        className="size-7 rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground dark:hover:bg-white/6"
      />
      <Link
        href={graphHref}
        title={t("editor:graphView")}
        aria-label={t("editor:graphView")}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground active:scale-95 dark:hover:bg-white/6"
      >
        <Network className="size-3.5" />
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t("editor:pageActions", "Page actions")}
              className="size-7 rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground dark:hover:bg-white/6"
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-48 text-xs">
          {!isReadOnly && (
            <DropdownMenuItem onClick={() => setIsCoverModalOpen(true)}>
              <ImageIcon className="size-3.5 text-muted-foreground" />
              <span>
                {hasCover ? t("editor:changeCover") : t("editor:addCover")}
              </span>
            </DropdownMenuItem>
          )}
          {hasCover && !isReadOnly && (
            <DropdownMenuItem onClick={() => void removeCoverImage()}>
              <Trash2 className="size-3.5 text-muted-foreground" />
              <span>{t("editor:removeCover")}</span>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<Link href={graphHref} />}>
            <Network className="size-3.5 text-muted-foreground" />
            <span>{t("editor:graphView")}</span>
          </DropdownMenuItem>
          {isLoggedIn && (
            <DropdownMenuItem onClick={() => setIsShareOpen(true)}>
              <Share2 className="size-3.5 text-muted-foreground" />
              <span>{t("common:share")}</span>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={!pageId}
            onClick={() => {
              if (pageId) toggleBookmarked(pageId);
            }}
          >
            {isBookmarked ? (
              <BookmarkCheck className="size-3.5 text-muted-foreground" />
            ) : (
              <Bookmark className="size-3.5 text-muted-foreground" />
            )}
            <span>
              {isBookmarked
                ? t("editor:removeFromBookmarks")
                : t("editor:addToBookmarks")}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <div className="group/header relative flex w-full flex-col">
      {shouldPortalMobileActions && slotElement
        ? createPortal(mobileTopBarActions, slotElement)
        : null}

      <PageHeaderCover
        sidePeekActions={sidePeekActions}
        showEmptyAddButton={false}
        coverModalOpen={isCoverModalOpen}
        onCoverModalOpenChange={setIsCoverModalOpen}
      />

      <div
        className={cn(
          "mx-auto w-full max-w-3xl px-6",
          hasCover ? "pt-4" : "pt-5",
        )}
      >
        <div className="flex items-center justify-between">
          <PageIcon />
          {!shouldPortalMobileActions && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {isReadOnly && (
                <div
                  className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 dark:text-amber-400 select-none"
                  title={t(
                    "common:viewOnlyDesc",
                    "You have read-only access to this workspace.",
                  )}
                >
                  <Eye className="size-3.5" />
                  <span>{t("common:viewOnly", "View only")}</span>
                </div>
              )}
              {isLoggedIn && (
                <>
                  <SyncStatusIndicator />
                  <CollabPresence />
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setIsShareOpen(true)}
                    className="gap-1.5 rounded-full border-border/40 text-xs font-medium text-foreground hover:bg-foreground/5 shadow-2xs"
                  >
                    <Share2 className="size-3.5 text-muted-foreground" />
                    <span>{t("common:share")}</span>
                  </Button>
                </>
              )}
              <BookmarkButton />
            </div>
          )}
        </div>
        <PageHeaderTitle showInlineGraph={!shouldPortalMobileActions} />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <PageHeaderTags className="mb-0" />
          {!hasCover && !isReadOnly && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setIsCoverModalOpen(true)}
              className="h-6 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ImageIcon className="size-3.5" />
              <span>{t("editor:addCover")}</span>
            </Button>
          )}
        </div>
      </div>

      {isLoggedIn && isShareOpen ? (
        <Suspense fallback={null}>
          <ShareModal
            open={isShareOpen}
            onOpenChange={setIsShareOpen}
            workspaceId={workspaceId}
            workspaceName={workspace?.name}
            workspaceIcon={workspace?.icon}
            pageId={pageId}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

function PageHeaderTitle({
  showInlineGraph = true,
}: {
  showInlineGraph?: boolean;
}) {
  const { t } = useTranslation(["editor", "common"]);
  const { isReadOnly } = useEditorPermissions();
  const { pageId: routePageId, workspaceId } = useParams<{
    pageId: string;
    workspaceId: string;
  }>();
  const contextPageId = useEditorPageIdContext();
  const pageId = contextPageId || routePageId;

  const sidebarTitle = useSidebarStore((state) =>
    pageId ? state.pages[pageId]?.title : undefined,
  );
  const documentTitle = useDocumentStore((state) => {
    const doc = state.currentDocument;
    if (!doc) return undefined;
    const rootId = doc.rootBlockId || "root";
    return (
      doc.blocks?.[rootId]?.properties?.title?.[0]?.text ??
      doc.blocks?.root?.properties?.title?.[0]?.text ??
      doc.title
    );
  });
  const updateTitle = useDocumentStore((state) => state.updateTitle);

  const titleText = documentTitle ?? sidebarTitle ?? "";

  const [prevPageId, setPrevPageId] = useState(pageId);
  const [prevTitle, setPrevTitle] = useState(titleText);
  const [exitingTitle, setExitingTitle] = useState<{
    id: string;
    text: string;
  } | null>(null);

  if (pageId !== prevPageId) {
    setPrevPageId(pageId);
    setExitingTitle({ id: prevPageId ?? "", text: prevTitle });
    setPrevTitle(titleText);
  } else if (titleText !== prevTitle) {
    setPrevTitle(titleText);
  }

  const hasExitingTitle = Boolean(exitingTitle);

  useEffect(() => {
    if (!hasExitingTitle) return;
    const timer = setTimeout(() => {
      setExitingTitle(null);
    }, 250);
    return () => clearTimeout(timer);
  }, [hasExitingTitle]);

  const handleTitleChange = async (newTitle: string) => {
    if (isReadOnly) return;
    await updateTitle(newTitle);
  };

  return (
    <div className="py-3 relative flex w-full items-center">
      {exitingTitle && (
        <div
          key={`exiting-${exitingTitle.id}`}
          className="pointer-events-none absolute inset-s-0 top-3 text-3xl leading-tight font-bold tracking-tight text-foreground md:text-[2.75rem] animate-page-title-outro select-none"
          aria-hidden="true"
          onAnimationEnd={() => setExitingTitle(null)}
        >
          {exitingTitle.text || t("common:untitled")}
        </div>
      )}
      <EditableContent
        key={pageId}
        html={titleText}
        placeholder={t("common:untitled")}
        readOnly={isReadOnly}
        className="text-3xl leading-tight font-bold tracking-tight text-foreground md:text-[2.75rem] animate-page-title"
        onChange={(newTitle: string) => {
          void handleTitleChange(newTitle);
        }}
      />
      {showInlineGraph && (
        <Link
          href={`/${ROUTES.workspace}/${encodeURI(workspaceId ?? "")}/${encodeURI(pageId ?? "")}/graph`}
          title={t("editor:graphView")}
          aria-label={t("editor:graphView")}
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-xl",
            "text-muted-foreground transition-[background-color,color,box-shadow,transform] duration-250 ease-(--spring)",
            "hover:bg-foreground/6 hover:text-foreground active:scale-95",
            "animate-page-graph",
          )}
        >
          <Network className="size-4" strokeWidth={1.5} />
        </Link>
      )}
    </div>
  );
}
