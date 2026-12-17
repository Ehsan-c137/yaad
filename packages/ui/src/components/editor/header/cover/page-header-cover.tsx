import { AlertCircle, ImageIcon, Maximize2, RefreshCw, X } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { Link } from "@/components/ui/link";
import { useEditorPermissions } from "@/context/use-editor-permissions";
import { useDocumentStore } from "@/hooks/editor/use-document-store-ui";
import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

import { useCoverResolution } from "./use-cover-resolution";

const CoverPickerModal = lazy(() =>
  import("./cover-picker-modal").then((m) => ({
    default: m.CoverPickerModal,
  })),
);

export interface SidePeekHeaderActions {
  fullPageHref: string;
  onClose: () => void;
}

function SidePeekCoverActions({
  actions,
  variant,
}: {
  actions: SidePeekHeaderActions;
  variant: "cover" | "inline";
}) {
  const { t } = useTranslation("editor");
  const isCover = variant === "cover";

  return (
    <div
      className={cn(
        "flex items-center gap-1",
        isCover &&
          cn(styles.material, "absolute top-4 end-4 z-10 rounded-xl p-1"),
      )}
    >
      <Link
        href={actions.fullPageHref}
        className={cn(
          "inline-flex size-7 items-center justify-center transition-colors",
          isCover
            ? "rounded-lg text-foreground/85 hover:bg-foreground/8 hover:text-foreground"
            : "rounded-xl text-muted-foreground hover:bg-foreground/6 hover:text-foreground",
        )}
        title={t("openFullPage")}
        aria-label={t("openFullPage")}
      >
        <Maximize2 className="size-3.5" />
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => actions.onClose()}
        className={cn(
          "size-7",
          isCover
            ? "rounded-lg text-foreground/85 hover:bg-foreground/8 hover:text-foreground"
            : "rounded-xl text-muted-foreground hover:text-foreground",
        )}
        title={t("closeSidePeek")}
        aria-label={t("closeSidePeek")}
      >
        <X className="size-3.5" />
      </Button>
    </div>
  );
}

export function PageHeaderCover({
  sidePeekActions,
  showEmptyAddButton = true,
  coverModalOpen,
  onCoverModalOpenChange,
}: {
  sidePeekActions?: SidePeekHeaderActions;
  showEmptyAddButton?: boolean;
  coverModalOpen?: boolean;
  onCoverModalOpenChange?: (open: boolean) => void;
} = {}) {
  const { t } = useTranslation("editor");
  const { isReadOnly } = useEditorPermissions();
  const [internalCoverModalOpen, setInternalCoverModalOpen] = useState(false);
  const isCoverModalOpen = coverModalOpen ?? internalCoverModalOpen;
  const setIsCoverModalOpen =
    onCoverModalOpenChange ?? setInternalCoverModalOpen;

  const coverImage = useDocumentStore(
    (state) => state.currentDocument?.coverImage,
  );
  const updatePageCover = useDocumentStore((store) => store.updateCoverImage);
  const removeCoverImage = useDocumentStore((store) => store.removeCoverImage);

  const { displayUrl, status, setImageLoaded, setImageError, retry } =
    useCoverResolution(coverImage);

  const hasCover = Boolean(coverImage);
  const isLoaded = status === "loaded";
  const isResolvingOrLoading = status === "resolving" || status === "loading";
  const hasError = status === "error";

  const handleSelectCover = async (url: string) => {
    if (isReadOnly) return;
    await updatePageCover(url);
  };

  const handleRemoveCover = async () => {
    if (isReadOnly) return;
    await removeCoverImage();
  };

  if (!hasCover) {
    if (isReadOnly && !sidePeekActions) return null;

    const coverModal = isCoverModalOpen ? (
      <Suspense fallback={null}>
        <CoverPickerModal
          isOpen={isCoverModalOpen}
          onClose={() => setIsCoverModalOpen(false)}
          onSelectCover={(url) => void handleSelectCover(url)}
          currentCover={coverImage}
        />
      </Suspense>
    ) : null;

    if (!showEmptyAddButton && !sidePeekActions) {
      return coverModal;
    }

    return (
      <>
        <div
          className={cn(
            "flex items-center justify-end px-4",
            sidePeekActions ? "pt-2.5" : "items-end",
          )}
        >
          <div className="mb-2 flex min-h-8 items-center gap-1.5 animate-page-cover-actions">
            {showEmptyAddButton && !isReadOnly && (
              <Button
                onClick={() => setIsCoverModalOpen(true)}
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
              >
                <ImageIcon className="size-3.5" />
                <span>{t("addCover")}</span>
              </Button>
            )}
            {sidePeekActions && (
              <SidePeekCoverActions
                actions={sidePeekActions}
                variant="inline"
              />
            )}
          </div>
        </div>

        {coverModal}
      </>
    );
  }

  return (
    <>
      <section
        className={cn(
          "group/cover relative w-full overflow-hidden bg-muted/30 md:h-72 h-56",
          "animate-page-cover",
        )}
        aria-label={t("pageCover", "Page Cover")}
      >
        {isResolvingOrLoading && (
          <div
            data-slot="cover-skeleton"
            className="absolute inset-0 bg-muted/40 animate-pulse pointer-events-none"
          />
        )}

        {hasError ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-muted/50 p-4 text-muted-foreground">
            <div className="flex items-center gap-2 text-sm font-medium">
              <AlertCircle className="size-4 text-destructive" />
              <span>{t("imageNotLoaded")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => retry()}
                className="h-7 text-xs"
              >
                <RefreshCw className="size-3 me-1" />
                {t("retry", "Retry")}
              </Button>
            </div>
          </div>
        ) : (
          displayUrl && (
            <Image
              data-slot="cover-image"
              src={displayUrl}
              alt={t("pageCover", "Page Cover")}
              fill
              priority
              className={cn(
                "size-full object-cover transition-[opacity,filter,transform] duration-500 ease-out",
                isLoaded
                  ? "opacity-100 scale-100 blur-0"
                  : "opacity-0 scale-105 blur-sm",
              )}
              onLoad={setImageLoaded}
              onError={setImageError}
            />
          )
        )}

        {sidePeekActions && (
          <SidePeekCoverActions actions={sidePeekActions} variant="cover" />
        )}

        {!isReadOnly && (isLoaded || hasError) && (
          <div
            className={cn(
              "material",
              "absolute end-4 bottom-4 flex items-center gap-1 rounded-xl p-1",
              "opacity-0 transition-opacity duration-200 group-hover/cover:opacity-100 focus-within:opacity-100",
              hasError && "opacity-100",
              "animate-page-cover-actions",
            )}
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCoverModalOpen(true)}
              className="rounded-lg text-xs"
            >
              {t("changeCover")}
            </Button>
            <span className="text-border" aria-hidden="true">
              |
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleRemoveCover()}
              className="rounded-lg text-xs"
            >
              {t("removeCover")}
            </Button>
          </div>
        )}
      </section>

      {isCoverModalOpen ? (
        <Suspense fallback={null}>
          <CoverPickerModal
            isOpen={isCoverModalOpen}
            onClose={() => setIsCoverModalOpen(false)}
            onSelectCover={(url) => void handleSelectCover(url)}
            currentCover={coverImage}
          />
        </Suspense>
      ) : null}
    </>
  );
}
