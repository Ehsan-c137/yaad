"use client";

import { AlertCircle, Check, CloudOff, RotateCw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useSyncStatus } from "@/hooks/editor/use-sync-status";
import { cn } from "@/lib/utils";

interface SyncStatusIndicatorProps {
  compact?: boolean;
}

export function SyncStatusIndicator({
  compact = false,
}: SyncStatusIndicatorProps = {}) {
  const { t } = useTranslation("common");
  const { saveState, pendingCount, triggerSync } = useSyncStatus();

  if (saveState === "saved") {
    if (compact) {
      return (
        <div
          data-testid="sync-status-saved"
          className="flex size-7 items-center justify-center rounded-md text-emerald-600 select-none dark:text-emerald-400"
          title={t("allChangesSaved")}
          aria-label={t("allChangesSaved")}
        >
          <Check className="size-3.5 stroke-[2.5]" />
        </div>
      );
    }

    return (
      <div
        data-testid="sync-status-saved"
        className="flex items-center gap-1.5 rounded-full border border-border/40 bg-muted/20 px-2.5 py-1 text-xs font-medium text-muted-foreground select-none transition-colors"
        title={t("allChangesSaved")}
      >
        <span className="flex size-3.5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Check className="size-2.5 stroke-[2.5]" />
        </span>
        <span>{t("saved")}</span>
      </div>
    );
  }

  if (saveState === "syncing") {
    if (compact) {
      return (
        <div
          data-testid="sync-status-syncing"
          className="flex size-7 items-center justify-center rounded-md text-sky-600 select-none dark:text-sky-400"
          title={t("syncing")}
          aria-label={t("syncing")}
        >
          <span className="inline-flex animate-spin">
            <RotateCw className="size-3.5" />
          </span>
        </div>
      );
    }

    return (
      <div
        data-testid="sync-status-syncing"
        className="flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-600 dark:text-sky-400 select-none transition-colors"
        title={t("syncing")}
      >
        <span className="inline-flex animate-spin">
          <RotateCw className="size-3.5" />
        </span>
        <span>{t("syncing")}</span>
      </div>
    );
  }

  if (saveState === "offline") {
    const label =
      pendingCount > 0
        ? t("savedOfflineWithCount", { count: pendingCount })
        : t("savedOffline");

    if (compact) {
      return (
        <div
          data-testid="sync-status-offline"
          className="flex h-7 items-center gap-1 px-1.5 text-xs font-medium text-amber-600 select-none dark:text-amber-400"
          title={label}
          aria-label={label}
        >
          <CloudOff className="size-3.5 shrink-0" />
          {pendingCount > 0 && (
            <span className="tabular-nums">{pendingCount}</span>
          )}
        </div>
      );
    }

    return (
      <div
        data-testid="sync-status-offline"
        className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 dark:text-amber-400 select-none transition-colors"
        title={label}
      >
        <CloudOff className="size-3.5" />
        <span>{label}</span>
      </div>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        data-testid="sync-status-error"
        onClick={triggerSync}
        className="flex size-7 cursor-pointer items-center justify-center rounded-md text-rose-600 transition-colors hover:bg-rose-500/10 select-none dark:text-rose-400"
        title={t("retrySync")}
        aria-label={t("retrySync")}
      >
        <AlertCircle className="size-3.5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="sync-status-error"
      onClick={triggerSync}
      className={cn(
        "flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400 select-none transition-colors",
      )}
      title={t("retrySync")}
    >
      <AlertCircle className="size-3.5" />
      <span>{t("syncError")}</span>
    </button>
  );
}
