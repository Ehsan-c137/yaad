import type {
  MarkdownFolderNode,
  MarkdownNote,
} from "@yaad/core/types/markdown";
import type { CSSProperties, NamedExoticComponent, ReactNode } from "react";

import { Button } from "@ui/button";
import {
  ChevronRight,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  Pencil,
  Pin,
  PinOff,
} from "lucide-react";
import { createContext, memo, use, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { downloadMarkdownFile } from "./markdown-export";
import { MarkdownOptionsMenu } from "./sidebar-markdown-options";

export interface SidebarMarkdownTreeActions {
  isCompactMobile: boolean;
  onToggleFolder: (path: string) => void;
  onSelectNote: (noteId: string) => void;
  onCreateNoteInFolder: (folder: string) => void;
  onRenameFolder: (path: string) => void;
  onDeleteFolder: (path: string) => void;
  onPinNote: (noteId: string) => void;
  onRenameNote: (note: MarkdownNote) => void;
  onMoveNote: (note: MarkdownNote) => void;
  onDeleteNote: (note: MarkdownNote) => void;
}

const SidebarMarkdownTreeContext =
  createContext<SidebarMarkdownTreeActions | null>(null);
SidebarMarkdownTreeContext.displayName = "SidebarMarkdownTreeContext";

export function SidebarMarkdownTreeProvider({
  value,
  children,
}: {
  value: SidebarMarkdownTreeActions;
  children: ReactNode;
}) {
  return (
    <SidebarMarkdownTreeContext value={value}>
      {children}
    </SidebarMarkdownTreeContext>
  );
}

function useSidebarMarkdownTree(): SidebarMarkdownTreeActions {
  const ctx = use(SidebarMarkdownTreeContext);

  if (!ctx) {
    throw new Error(
      "useSidebarMarkdownTree must be used within SidebarMarkdownTreeProvider",
    );
  }

  return ctx;
}

const INDENT_STEP_PX = 12;
const TREE_ROW_CLASS =
  "group relative my-px flex items-center rounded-lg pe-1 transition-colors duration-(--press-duration) ease-(--spring)";
const TREE_ROW_HOVER_CLASS = "hover:bg-foreground/5 dark:hover:bg-white/6";

function getTreeIndentStyle(
  depth: number,
  baseOffsetPx: number,
): CSSProperties {
  return { paddingInlineStart: `${depth * INDENT_STEP_PX + baseOffsetPx}px` };
}

function getActionsWrapperClass(
  isCompactMobile: boolean,
  hasGap = false,
): string {
  return cn(
    "ms-auto flex shrink-0 items-center pe-0.5",
    hasGap && "gap-0.5",
    !isCompactMobile &&
      "opacity-0 transition-opacity duration-(--press-duration) group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100",
  );
}

interface NoteTreeItemProps {
  note: MarkdownNote;
  depth: number;
  isActive: boolean;
}

function NoteTreeItemBase({ note, depth, isActive }: NoteTreeItemProps) {
  const { t } = useTranslation(["markdown", "common"]);
  const {
    isCompactMobile,
    onSelectNote,
    onPinNote,
    onRenameNote,
    onMoveNote,
    onDeleteNote,
  } = useSidebarMarkdownTree();

  const noteTitle = note.title || t("common:untitled");

  const noteActions = useMemo(
    () => [
      {
        id: "toggle-pin",
        label: note.isPinned ? t("markdown:unpinNote") : t("markdown:pinNote"),
        icon: note.isPinned ? (
          <PinOff className="size-3.5 shrink-0" />
        ) : (
          <Pin className="size-3.5 shrink-0" />
        ),
        onSelect: () => onPinNote(note.id),
      },
      {
        id: "rename-note",
        label: t("markdown:renameNote"),
        icon: <Pencil className="size-3.5 shrink-0" />,
        onSelect: () => onRenameNote(note),
      },
      {
        id: "move-note",
        label: t("markdown:moveToFolder"),
        icon: <Folder className="size-3.5 shrink-0" />,
        onSelect: () => onMoveNote(note),
      },
      {
        id: "export-markdown",
        label: t("markdown:exportMarkdown"),
        icon: <Download className="size-3.5 shrink-0" />,
        onSelect: () => downloadMarkdownFile(note.title, note.content),
      },
    ],
    [note, onMoveNote, onPinNote, onRenameNote, t],
  );

  const destructiveAction = useMemo(
    () => ({
      label: t("common:delete"),
      onSelect: () => onDeleteNote(note),
    }),
    [note, onDeleteNote, t],
  );

  return (
    <div
      className={cn(
        TREE_ROW_CLASS,
        isActive
          ? "bg-(--accent-blue-tint) font-medium text-(--accent-blue)"
          : cn("text-foreground/85", TREE_ROW_HOVER_CLASS),
      )}
      style={getTreeIndentStyle(depth, 12)}
    >
      <button
        type="button"
        aria-current={isActive ? "page" : undefined}
        onClick={() => onSelectNote(note.id)}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5 text-start text-[13px]",
          isCompactMobile ? "min-h-11 py-2" : "min-h-7 py-1",
        )}
      >
        <FileText
          aria-hidden="true"
          className="size-3.5 shrink-0 opacity-75"
          strokeWidth={1.6}
        />
        <span className="truncate">{noteTitle}</span>
        {note.isPinned ? (
          <Pin
            aria-hidden="true"
            className="size-2.5 shrink-0 text-primary/70"
          />
        ) : null}
      </button>

      <div className={getActionsWrapperClass(isCompactMobile)}>
        <MarkdownOptionsMenu
          headerTitle={noteTitle}
          headerIcon={
            <FileText
              className="size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.6}
            />
          }
          optionsLabel={t("markdown:noteOptions")}
          actions={noteActions}
          destructiveAction={destructiveAction}
        />
      </div>
    </div>
  );
}

export const NoteTreeItem = memo(NoteTreeItemBase);

interface FolderTreeItemProps {
  node: MarkdownFolderNode;
  depth: number;
  expandedSet: ReadonlySet<string>;
  forceExpand: boolean;
  activeNoteId: string | null;
}

export const FolderTreeItem: NamedExoticComponent<FolderTreeItemProps> = memo(
  function FolderTreeItemImpl({
    node,
    depth,
    expandedSet,
    forceExpand,
    activeNoteId,
  }: FolderTreeItemProps) {
    const { t } = useTranslation(["markdown", "common"]);
    const {
      isCompactMobile,
      onToggleFolder,
      onCreateNoteInFolder,
      onRenameFolder,
      onDeleteFolder,
    } = useSidebarMarkdownTree();

    const isExpanded = forceExpand || expandedSet.has(node.path);

    const folderActions = useMemo(
      () => [
        {
          id: "new-note",
          label: t("markdown:newNoteHere"),
          icon: <FilePlus className="size-3.5 shrink-0" />,
          onSelect: () => onCreateNoteInFolder(node.path),
        },
        {
          id: "rename-folder",
          label: t("markdown:renameFolder"),
          icon: <Pencil className="size-3.5 shrink-0" />,
          onSelect: () => onRenameFolder(node.path),
        },
      ],
      [node.path, onCreateNoteInFolder, onRenameFolder, t],
    );

    const destructiveAction = useMemo(
      () => ({
        label: t("common:delete"),
        onSelect: () => onDeleteFolder(node.path),
      }),
      [node.path, onDeleteFolder, t],
    );

    return (
      <div>
        <div
          className={cn(TREE_ROW_CLASS, TREE_ROW_HOVER_CLASS, "text-sm")}
          style={getTreeIndentStyle(depth, 4)}
        >
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => onToggleFolder(node.path)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1.5 text-start text-[13px] font-medium text-foreground/85",
              isCompactMobile ? "min-h-11 py-2" : "min-h-7 py-1",
            )}
          >
            <ChevronRight
              aria-hidden="true"
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 rtl:rotate-180",
                isExpanded && "rotate-90 rtl:rotate-90",
              )}
            />
            {isExpanded ? (
              <FolderOpen
                aria-hidden="true"
                className="size-3.5 shrink-0 text-primary/80"
              />
            ) : (
              <Folder
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            )}
            <span className="truncate">{node.name}</span>
          </button>

          <div className={getActionsWrapperClass(isCompactMobile, true)}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title={t("markdown:newNote")}
              aria-label={t("markdown:newNote")}
              onClick={(e) => {
                e.stopPropagation();
                onCreateNoteInFolder(node.path);
              }}
            >
              <FilePlus className="size-3" />
            </Button>
            <MarkdownOptionsMenu
              headerTitle={node.name}
              headerIcon={
                <Folder className="size-3.5 shrink-0 text-muted-foreground" />
              }
              optionsLabel={t("markdown:folderOptions")}
              actions={folderActions}
              destructiveAction={destructiveAction}
            />
          </div>
        </div>

        {isExpanded ? (
          <div>
            {node.folders.map((sub) => (
              <FolderTreeItem
                key={sub.path}
                node={sub}
                depth={depth + 1}
                expandedSet={expandedSet}
                forceExpand={forceExpand}
                activeNoteId={activeNoteId}
              />
            ))}
            {node.notes.map((note) => (
              <NoteTreeItem
                key={note.id}
                note={note}
                depth={depth + 1}
                isActive={activeNoteId === note.id}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  },
);
