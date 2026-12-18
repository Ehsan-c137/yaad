import type { MarkdownNote } from "@yaad/core/types/markdown";

import { ROUTES } from "@yaad/core/constants/routes";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import {
  buildFolderTree,
  normalizeFolderPath,
} from "@yaad/core/lib/markdown/markdown-links";
import { useMarkdownStore } from "@yaad/core/store/use-markdown-store";
import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { useSidebarToggle } from "@/hooks/sidebar/use-sidebar-toggle";
import { useMediaQuery } from "@/hooks/use-media-query";

export type PromptDialogState =
  | { type: "create-folder"; value: string }
  | { type: "move-note"; noteId: string; value: string }
  | { type: "rename-folder"; oldPath: string; value: string }
  | { type: "rename-note"; noteId: string; value: string };

export type DeleteConfirmState =
  { type: "folder"; folderPath: string } | { type: "note"; note: MarkdownNote };

const EMPTY_FOLDERS: string[] = [];
const MARKDOWN_EXT_REGEX = /\.(?:markdown|md|txt)$/i;

function buildMarkdownRoute(
  workspaceId: string,
  noteId?: string | null,
): string {
  const base = `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}`;
  return noteId ? `${base}/${noteId}` : base;
}

export function useSidebarMarkdown() {
  const { t } = useTranslation(["markdown", "common"]);
  const navigate = useNavigate();
  const { noteId: routeNoteId } = useParams<{ noteId?: string }>();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const isCompactMobile = useMediaQuery("(max-width: 640px)");
  const toggleSidebar = useSidebarToggle();

  const activeWorkspaceId =
    useWorkspaceStore((s) => s.activeWorkspaceId) ?? DEFAULT_WORKSPACE;
  const notesMap = useMarkdownStore((s) => s.notes);
  const activeNoteId = useMarkdownStore((s) => s.activeNoteId);
  const loadedWorkspaceId = useMarkdownStore((s) => s.loadedWorkspaceId);
  const hasHydrated = useMarkdownStore((s) => s.hasHydrated);
  const explicitFolders = useMarkdownStore(
    (s) => s.explicitFoldersByWorkspace[activeWorkspaceId] ?? EMPTY_FOLDERS,
  );
  const expandedFolders = useMarkdownStore(
    (s) => s.expandedFoldersByWorkspace[activeWorkspaceId] ?? EMPTY_FOLDERS,
  );
  const loadWorkspaceMarkdownNotes = useMarkdownStore(
    (s) => s.loadWorkspaceMarkdownNotes,
  );

  const [filterQuery, setFilterQuery] = useState("");
  const deferredFilterQuery = useDeferredValue(filterQuery);
  const [promptDialog, setPromptDialog] = useState<PromptDialogState | null>(
    null,
  );
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );

  useEffect(() => {
    if (activeWorkspaceId && loadedWorkspaceId !== activeWorkspaceId) {
      void loadWorkspaceMarkdownNotes(activeWorkspaceId);
    }
  }, [activeWorkspaceId, loadedWorkspaceId, loadWorkspaceMarkdownNotes]);

  const workspaceNotes = useMemo(
    () =>
      Object.values(notesMap).filter(
        (n): n is MarkdownNote =>
          n?.workspaceId === activeWorkspaceId && !n.isDeleted,
      ),
    [notesMap, activeWorkspaceId],
  );

  const normalizedQuery = deferredFilterQuery.trim().toLowerCase();
  const isFiltering = normalizedQuery.length > 0;
  const hasFilterQuery = filterQuery.trim().length > 0;

  const filteredNotes = useMemo(() => {
    if (!normalizedQuery) return workspaceNotes;
    return workspaceNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(normalizedQuery) ||
        n.folder.toLowerCase().includes(normalizedQuery) ||
        n.content.toLowerCase().includes(normalizedQuery),
    );
  }, [workspaceNotes, normalizedQuery]);

  const expandedSet = useMemo(
    () => new Set(expandedFolders),
    [expandedFolders],
  );

  const tree = useMemo(
    () =>
      buildFolderTree(
        filteredNotes,
        isFiltering ? EMPTY_FOLDERS : explicitFolders,
      ),
    [filteredNotes, isFiltering, explicitFolders],
  );

  const currentNoteId = routeNoteId ?? activeNoteId;
  const isEmpty =
    tree.folders.length === 0 && tree.notes.length === 0 && hasHydrated;

  const navigateToNote = useCallback(
    (targetId: string) => {
      useMarkdownStore.getState().setActiveNoteId(targetId);
      void navigate(buildMarkdownRoute(activeWorkspaceId, targetId));

      if (isMobile && useSidebarStore.getState().isSidebarOpen) {
        toggleSidebar();
      }
    },
    [activeWorkspaceId, isMobile, navigate, toggleSidebar],
  );

  const createNoteInFolder = useCallback(
    (folder = "") => {
      const created = useMarkdownStore
        .getState()
        .createNote(activeWorkspaceId, { folder });
      navigateToNote(created.id);
    },
    [activeWorkspaceId, navigateToNote],
  );

  const toggleFolder = useCallback(
    (path: string) => {
      useMarkdownStore.getState().toggleFolderExpanded(activeWorkspaceId, path);
    },
    [activeWorkspaceId],
  );

  const togglePinNote = useCallback((noteId: string) => {
    useMarkdownStore.getState().togglePinNote(noteId);
  }, []);

  const importFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      const settled = await Promise.allSettled(
        files.map(async (file) => ({
          title: file.name.replace(MARKDOWN_EXT_REGEX, "") || "Untitled",
          content: await file.text(),
        })),
      );

      const imported = settled.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );

      if (imported.length === 0) return;

      const { createNote } = useMarkdownStore.getState();
      let lastCreatedId: string | null = null;

      for (const { title, content } of imported) {
        const created = createNote(activeWorkspaceId, { title, content });
        lastCreatedId = created.id;
      }

      toast.success(t("markdown:importedCount", { count: imported.length }));

      if (lastCreatedId) {
        navigateToNote(lastCreatedId);
      }
    },
    [activeWorkspaceId, navigateToNote, t],
  );

  const openCreateFolderDialog = useCallback(() => {
    setPromptDialog({ type: "create-folder", value: "" });
  }, []);

  const openRenameFolderDialog = useCallback((path: string) => {
    setPromptDialog({ type: "rename-folder", oldPath: path, value: path });
  }, []);

  const openRenameNoteDialog = useCallback((note: MarkdownNote) => {
    setPromptDialog({
      type: "rename-note",
      noteId: note.id,
      value: note.title,
    });
  }, []);

  const openMoveNoteDialog = useCallback((note: MarkdownNote) => {
    setPromptDialog({
      type: "move-note",
      noteId: note.id,
      value: note.folder,
    });
  }, []);

  const closePromptDialog = useCallback(() => {
    setPromptDialog(null);
  }, []);

  const submitPrompt = useCallback(
    (dialog: PromptDialogState, rawValue: string) => {
      const store = useMarkdownStore.getState();

      if (dialog.type === "create-folder") {
        const clean = normalizeFolderPath(rawValue);

        if (clean) {
          store.createFolder(activeWorkspaceId, clean);
        }
      } else if (dialog.type === "rename-note") {
        const trimmed = rawValue.trim();

        if (trimmed) {
          store.renameNote(dialog.noteId, trimmed);
        }
      } else if (dialog.type === "move-note") {
        store.moveNoteToFolder(dialog.noteId, normalizeFolderPath(rawValue));
      } else {
        const clean = normalizeFolderPath(rawValue);

        if (clean) {
          store.renameFolder(activeWorkspaceId, dialog.oldPath, clean);
        }
      }

      setPromptDialog(null);
    },
    [activeWorkspaceId],
  );

  const openDeleteFolderConfirm = useCallback((folderPath: string) => {
    setDeleteConfirm({ type: "folder", folderPath });
  }, []);

  const openDeleteNoteConfirm = useCallback((note: MarkdownNote) => {
    setDeleteConfirm({ type: "note", note });
  }, []);

  const closeDeleteConfirm = useCallback(() => {
    setDeleteConfirm(null);
  }, []);

  const confirmDelete = useCallback(
    (target: DeleteConfirmState, deleteFolderNotes = false) => {
      const store = useMarkdownStore.getState();

      if (target.type === "note") {
        const deletedId = target.note.id;
        store.deleteNote(deletedId);

        if (currentNoteId === deletedId) {
          const nextId = useMarkdownStore.getState().activeNoteId;
          void navigate(buildMarkdownRoute(activeWorkspaceId, nextId));
        }
      } else {
        store.deleteFolder(
          activeWorkspaceId,
          target.folderPath,
          deleteFolderNotes ? "delete_notes" : "move_to_root",
        );

        if (
          deleteFolderNotes &&
          currentNoteId &&
          !useMarkdownStore.getState().notes[currentNoteId]
        ) {
          const nextId = useMarkdownStore.getState().activeNoteId;
          void navigate(buildMarkdownRoute(activeWorkspaceId, nextId));
        }
      }

      setDeleteConfirm(null);
    },
    [activeWorkspaceId, currentNoteId, navigate],
  );

  return {
    hasHydrated,
    isCompactMobile,
    filterQuery,
    setFilterQuery,
    hasFilterQuery,
    isFiltering,
    expandedSet,
    tree,
    currentNoteId,
    isEmpty,
    promptDialog,
    deleteConfirm,
    navigateToNote,
    createNoteInFolder,
    toggleFolder,
    togglePinNote,
    importFiles,
    openCreateFolderDialog,
    openRenameFolderDialog,
    openRenameNoteDialog,
    openMoveNoteDialog,
    closePromptDialog,
    submitPrompt,
    openDeleteFolderConfirm,
    openDeleteNoteConfirm,
    closeDeleteConfirm,
    confirmDelete,
  };
}
