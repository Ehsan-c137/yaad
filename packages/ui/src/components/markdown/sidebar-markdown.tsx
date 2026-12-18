import type { ChangeEvent } from "react";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { FilePlus, FileText, FolderPlus, Search, Upload } from "lucide-react";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

import {
  MarkdownDeleteDialog,
  MarkdownPromptDialog,
} from "./sidebar-markdown-dialogs";
import {
  FolderTreeItem,
  NoteTreeItem,
  SidebarMarkdownTreeProvider,
} from "./sidebar-markdown-tree";
import { useSidebarMarkdown } from "./use-sidebar-markdown";

const LOADING_SKELETON = (
  <div className="space-y-1.5 p-2">
    <div className={cn(styles.skeleton, "h-4 w-3/4 rounded-full")} />
    <div className={cn(styles.skeleton, "h-4 w-2/3 rounded-full")} />
    <div className={cn(styles.skeleton, "h-4 w-1/2 rounded-full")} />
  </div>
);

interface SidebarMarkdownHeaderProps {
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onImportFiles: (files: File[]) => Promise<void>;
}

function SidebarMarkdownHeader({
  onCreateNote,
  onCreateFolder,
  onImportFiles,
}: SidebarMarkdownHeaderProps) {
  const { t } = useTranslation(["markdown"]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";

    if (files.length > 0) {
      void onImportFiles(files);
    }
  };

  return (
    <div className="flex items-center justify-between px-2 pb-1.5">
      <span className={styles.sectionLabel}>{t("markdown:notesSection")}</span>
      <div className="flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("markdown:newNote")}
          aria-label={t("markdown:newNote")}
          onClick={onCreateNote}
        >
          <FilePlus className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("markdown:newFolder")}
          aria-label={t("markdown:newFolder")}
          onClick={onCreateFolder}
        >
          <FolderPlus className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("markdown:importMarkdown")}
          aria-label={t("markdown:importMarkdown")}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-3.5" strokeWidth={1.75} />
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.markdown,.txt"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    </div>
  );
}

interface SidebarMarkdownFilterProps {
  value: string;
  onChange: (value: string) => void;
}

function SidebarMarkdownFilter({
  value,
  onChange,
}: SidebarMarkdownFilterProps) {
  const { t } = useTranslation(["markdown"]);

  return (
    <div className="px-1.5 pb-2">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute inset-s-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && value) {
              e.preventDefault();
              onChange("");
            }
          }}
          placeholder={t("markdown:filterNotes")}
          aria-label={t("markdown:filterNotes")}
          className="h-7 rounded-xl ps-7 text-xs"
        />
      </div>
    </div>
  );
}

export function SidebarMarkdown() {
  const { t } = useTranslation(["markdown"]);
  const {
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
  } = useSidebarMarkdown();

  const treeActions = useMemo(
    () => ({
      isCompactMobile,
      onToggleFolder: toggleFolder,
      onSelectNote: navigateToNote,
      onCreateNoteInFolder: createNoteInFolder,
      onRenameFolder: openRenameFolderDialog,
      onDeleteFolder: openDeleteFolderConfirm,
      onPinNote: togglePinNote,
      onRenameNote: openRenameNoteDialog,
      onMoveNote: openMoveNoteDialog,
      onDeleteNote: openDeleteNoteConfirm,
    }),
    [
      isCompactMobile,
      toggleFolder,
      navigateToNote,
      createNoteInFolder,
      openRenameFolderDialog,
      openDeleteFolderConfirm,
      togglePinNote,
      openRenameNoteDialog,
      openMoveNoteDialog,
      openDeleteNoteConfirm,
    ],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col px-1 pt-2">
      <SidebarMarkdownHeader
        onCreateNote={() => createNoteInFolder("")}
        onCreateFolder={openCreateFolderDialog}
        onImportFiles={importFiles}
      />

      <SidebarMarkdownFilter value={filterQuery} onChange={setFilterQuery} />

      <div className="scroll-fade min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-0.5 pb-2">
        {!hasHydrated ? (
          LOADING_SKELETON
        ) : isEmpty ? (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <FileText
              aria-hidden="true"
              strokeWidth={1}
              className="vibrancy-tertiary size-8"
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hasFilterQuery
                ? t("markdown:noMatchingNotes")
                : t("markdown:noNotesHint")}
            </p>
          </div>
        ) : (
          <SidebarMarkdownTreeProvider value={treeActions}>
            <nav
              aria-label={t("markdown:notesSection")}
              className="space-y-0.5"
            >
              {tree.folders.map((folderNode) => (
                <FolderTreeItem
                  key={folderNode.path}
                  node={folderNode}
                  depth={0}
                  expandedSet={expandedSet}
                  forceExpand={isFiltering}
                  activeNoteId={currentNoteId}
                />
              ))}

              {tree.notes.map((note) => (
                <NoteTreeItem
                  key={note.id}
                  note={note}
                  depth={0}
                  isActive={currentNoteId === note.id}
                />
              ))}
            </nav>
          </SidebarMarkdownTreeProvider>
        )}
      </div>

      <MarkdownPromptDialog
        dialog={promptDialog}
        onClose={closePromptDialog}
        onSubmit={submitPrompt}
      />

      <MarkdownDeleteDialog
        target={deleteConfirm}
        onClose={closeDeleteConfirm}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
