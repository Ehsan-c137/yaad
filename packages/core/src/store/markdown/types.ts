import type {
  MarkdownEditorMode,
  MarkdownNote,
  MarkdownNoteMap,
} from "@yaad/core/types/markdown";

export interface MarkdownMutationOptions {
  skipPersistence?: boolean;
}

export interface CreateMarkdownNoteOptions {
  title?: string;
  folder?: string;
  content?: string;
  activate?: boolean;
}

export interface UpdateMarkdownNoteOptions {
  immediate?: boolean;
}

export interface RenameMarkdownNoteOptions {
  updateWikilinks?: boolean;
}

export type DeleteFolderMode = "delete_notes" | "move_to_root";

export interface MarkdownStoreState {
  notes: MarkdownNoteMap;
  activeNoteId: string | null;
  activeNoteIdByWorkspace: Record<string, string | null>;
  loadedWorkspaceId: string | null;
  isLoading: boolean;
  hasHydrated: boolean;
  editorMode: MarkdownEditorMode;
  isBacklinksOpen: boolean;
  explicitFoldersByWorkspace: Record<string, string[]>;
  expandedFoldersByWorkspace: Record<string, string[]>;

  loadWorkspaceMarkdownNotes: (workspaceId: string) => Promise<void>;
  setActiveNoteId: (noteId: string | null) => void;
  setEditorMode: (mode: MarkdownEditorMode) => void;
  toggleBacklinksOpen: () => void;

  createNote: (
    workspaceId: string,
    options?: CreateMarkdownNoteOptions,
  ) => MarkdownNote;
  updateNoteContent: (
    noteId: string,
    content: string,
    options?: UpdateMarkdownNoteOptions,
  ) => void;
  renameNote: (
    noteId: string,
    newTitle: string,
    options?: RenameMarkdownNoteOptions,
  ) => void;
  moveNoteToFolder: (noteId: string, folder: string) => void;
  togglePinNote: (noteId: string) => void;
  deleteNote: (noteId: string, options?: MarkdownMutationOptions) => void;

  createFolder: (workspaceId: string, rawPath: string) => string;
  renameFolder: (workspaceId: string, oldPath: string, newPath: string) => void;
  deleteFolder: (
    workspaceId: string,
    folderPath: string,
    mode?: DeleteFolderMode,
  ) => void;
  toggleFolderExpanded: (workspaceId: string, folderPath: string) => void;

  openOrCreateByWikilink: (
    workspaceId: string,
    target: string,
    currentFolder?: string,
  ) => MarkdownNote;

  upsertNoteFromRemote: (note: MarkdownNote) => void;
  removeNoteFromRemote: (noteId: string) => void;
  flushPendingSaves: () => Promise<void>;
}
