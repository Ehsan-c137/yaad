import type { SubmitEvent } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@ui/alert-dialog";
import { Button } from "@ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Input } from "@ui/input";
import { normalizeFolderPath } from "@yaad/core/lib/markdown/markdown-links";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type {
  DeleteConfirmState,
  PromptDialogState,
} from "./use-sidebar-markdown";

interface MarkdownPromptDialogProps {
  dialog: PromptDialogState | null;
  onClose: () => void;
  onSubmit: (dialog: PromptDialogState, value: string) => void;
}

function getPromptTitleKey(type: PromptDialogState["type"]) {
  switch (type) {
    case "create-folder":
      return "markdown:newFolder" as const;

    case "rename-note":
      return "markdown:renameNote" as const;

    case "move-note":
      return "markdown:moveToFolder" as const;

    case "rename-folder":
      return "markdown:renameFolder" as const;
  }
}

function isPromptValueValid(
  type: PromptDialogState["type"],
  value: string,
): boolean {
  if (type === "move-note") return true;
  if (type === "rename-note") return value.trim().length > 0;
  return normalizeFolderPath(value).length > 0;
}

export function MarkdownPromptDialog({
  dialog,
  onClose,
  onSubmit,
}: MarkdownPromptDialogProps) {
  const { t } = useTranslation(["markdown", "common"]);
  const [prevDialog, setPrevDialog] = useState<PromptDialogState | null>(
    dialog,
  );
  const [renderedDialog, setRenderedDialog] =
    useState<PromptDialogState | null>(dialog);
  const [value, setValue] = useState(dialog?.value ?? "");

  if (dialog !== prevDialog) {
    setPrevDialog(dialog);

    if (dialog !== null) {
      setRenderedDialog(dialog);
      setValue(dialog.value);
    }
  }

  const activeDialog = dialog ?? renderedDialog;
  const title = activeDialog ? t(getPromptTitleKey(activeDialog.type)) : "";
  const canSubmit = activeDialog
    ? isPromptValueValid(activeDialog.type, value)
    : false;

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dialog || !canSubmit) return;
    onSubmit(dialog, value);
  };

  return (
    <Dialog
      open={dialog !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            aria-label={title}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={
              activeDialog?.type === "move-note"
                ? t("markdown:folderPathPlaceholder")
                : t("markdown:namePlaceholder")
            }
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common:cancel")}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {t("common:save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface MarkdownDeleteDialogProps {
  target: DeleteConfirmState | null;
  onClose: () => void;
  onConfirm: (target: DeleteConfirmState, deleteFolderNotes?: boolean) => void;
}

export function MarkdownDeleteDialog({
  target,
  onClose,
  onConfirm,
}: MarkdownDeleteDialogProps) {
  const { t } = useTranslation(["markdown", "common"]);
  const [prevTarget, setPrevTarget] = useState<DeleteConfirmState | null>(
    target,
  );
  const [renderedTarget, setRenderedTarget] =
    useState<DeleteConfirmState | null>(target);

  if (target !== prevTarget) {
    setPrevTarget(target);

    if (target !== null) {
      setRenderedTarget(target);
    }
  }

  const activeTarget = target ?? renderedTarget;

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {activeTarget?.type === "note"
              ? t("markdown:deleteNoteTitle", {
                  title: activeTarget.note.title || t("common:untitled"),
                })
              : t("markdown:deleteFolderTitle", {
                  path: activeTarget?.folderPath ?? "",
                })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {activeTarget?.type === "note"
              ? t("markdown:deleteNoteDesc")
              : t("markdown:deleteFolderDesc")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common:cancel")}</AlertDialogCancel>
          {activeTarget?.type === "folder" ? (
            <AlertDialogAction
              variant="outline"
              onClick={() => {
                if (target) onConfirm(target, false);
              }}
            >
              {t("markdown:keepNotesMoveRoot")}
            </AlertDialogAction>
          ) : null}
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              if (target) onConfirm(target, true);
            }}
          >
            {t("common:delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
