import type { MarkdownNote, MarkdownNoteMap } from "@yaad/core/types/markdown";

import { generateMarkdownNoteId } from "@yaad/core/lib/id";
import {
  normalizeFolderPath,
  resolveWikilinkTarget,
  rewriteWikilinksOnRename,
} from "@yaad/core/lib/markdown/markdown-links";
import { storage } from "@yaad/core/lib/storage/storage-provider";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type {
  CreateMarkdownNoteOptions,
  DeleteFolderMode,
  MarkdownMutationOptions,
  MarkdownStoreState,
  RenameMarkdownNoteOptions,
  UpdateMarkdownNoteOptions,
} from "./types";

const SAVE_DEBOUNCE_MS = 350;

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingSaves = new Map<string, MarkdownNote>();
let inFlightWorkspaceLoad: {
  workspaceId: string;
  promise: Promise<void>;
} | null = null;

function cancelPendingSave(noteId: string): void {
  const timer = debounceTimers.get(noteId);

  if (timer) {
    clearTimeout(timer);
    debounceTimers.delete(noteId);
  }

  pendingSaves.delete(noteId);
}

function scheduleNoteSave(note: MarkdownNote, immediate = false): void {
  const existingTimer = debounceTimers.get(note.id);

  if (existingTimer) {
    clearTimeout(existingTimer);
    debounceTimers.delete(note.id);
  }

  if (immediate) {
    pendingSaves.delete(note.id);
    void storage.saveMarkdownNote?.(note);
    return;
  }

  pendingSaves.set(note.id, note);
  const timer = setTimeout(() => {
    debounceTimers.delete(note.id);
    const latest = pendingSaves.get(note.id);

    if (latest) {
      pendingSaves.delete(note.id);
      void storage.saveMarkdownNote?.(latest);
    }
  }, SAVE_DEBOUNCE_MS);

  debounceTimers.set(note.id, timer);
}

async function flushAllPendingSaves(): Promise<void> {
  const entries = Array.from(pendingSaves.values());

  for (const timer of debounceTimers.values()) {
    clearTimeout(timer);
  }

  debounceTimers.clear();
  pendingSaves.clear();

  if (entries.length > 0 && storage.saveMarkdownNote) {
    await Promise.all(entries.map((note) => storage.saveMarkdownNote!(note)));
  }
}

function getUniqueUntitledTitle(
  existingNotes: readonly MarkdownNote[],
  folder: string,
): string {
  const normFolder = normalizeFolderPath(folder).toLowerCase();
  const siblingTitles = new Set(
    existingNotes
      .filter(
        (n) =>
          !n.isDeleted &&
          normalizeFolderPath(n.folder).toLowerCase() === normFolder,
      )
      .map((n) => n.title.trim().toLowerCase()),
  );

  if (!siblingTitles.has("untitled")) {
    return "Untitled";
  }

  let idx = 2;

  while (siblingTitles.has(`untitled ${idx}`)) {
    idx += 1;
  }

  return `Untitled ${idx}`;
}

function pickNextActiveNoteId(
  notes: MarkdownNoteMap,
  workspaceId: string,
  preferredId?: string | null,
): string | null {
  const preferred = preferredId ? notes[preferredId] : undefined;

  if (preferred?.workspaceId === workspaceId && !preferred.isDeleted) {
    return preferred.id;
  }

  const candidates = Object.values(notes)
    .filter(
      (n): n is MarkdownNote =>
        n !== undefined && n.workspaceId === workspaceId && !n.isDeleted,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return candidates[0]?.id ?? null;
}

function replaceFolderPrefix(
  folder: string,
  oldPrefix: string,
  newPrefix: string,
): string {
  const clean = normalizeFolderPath(folder);

  if (clean === oldPrefix) {
    return newPrefix;
  }

  if (clean.startsWith(`${oldPrefix}/`)) {
    const suffix = clean.slice(oldPrefix.length + 1);
    return newPrefix ? `${newPrefix}/${suffix}` : suffix;
  }

  return clean;
}

export const useMarkdownStore = create<MarkdownStoreState>()(
  persist(
    (set, get) => ({
      notes: {},
      activeNoteId: null,
      activeNoteIdByWorkspace: {},
      loadedWorkspaceId: null,
      isLoading: false,
      hasHydrated: false,
      editorMode: "live",
      isBacklinksOpen: true,
      explicitFoldersByWorkspace: {},
      expandedFoldersByWorkspace: {},

      loadWorkspaceMarkdownNotes: async (workspaceId: string) => {
        if (inFlightWorkspaceLoad?.workspaceId === workspaceId) {
          return inFlightWorkspaceLoad.promise;
        }

        const run = (async () => {
          set({ isLoading: true });
          await flushAllPendingSaves();

          try {
            const fetched =
              (await storage.getMarkdownNotes?.(workspaceId)) ?? [];
            const nextNotes: MarkdownNoteMap = {};

            for (const existing of Object.values(get().notes)) {
              if (existing && existing.workspaceId !== workspaceId) {
                nextNotes[existing.id] = existing;
              }
            }

            for (const note of fetched) {
              if (note.workspaceId === workspaceId && !note.isDeleted) {
                nextNotes[note.id] = {
                  ...note,
                  folder: normalizeFolderPath(note.folder),
                };
              }
            }

            const rememberedId = get().activeNoteIdByWorkspace[workspaceId];
            const nextActiveId = pickNextActiveNoteId(
              nextNotes,
              workspaceId,
              rememberedId,
            );

            set((state) => ({
              notes: nextNotes,
              activeNoteId: nextActiveId,
              activeNoteIdByWorkspace: {
                ...state.activeNoteIdByWorkspace,
                [workspaceId]: nextActiveId,
              },
              loadedWorkspaceId: workspaceId,
              hasHydrated: true,
              isLoading: false,
            }));
          } catch (error) {
            console.error(
              `[useMarkdownStore] Failed to load notes for ${workspaceId}:`,
              error,
            );
            set({
              loadedWorkspaceId: workspaceId,
              hasHydrated: true,
              isLoading: false,
            });
          }
        })().finally(() => {
          if (inFlightWorkspaceLoad?.workspaceId === workspaceId) {
            inFlightWorkspaceLoad = null;
          }
        });

        inFlightWorkspaceLoad = { workspaceId, promise: run };
        return run;
      },

      setActiveNoteId: (noteId) => {
        void flushAllPendingSaves();

        set((state) => {
          const targetNote = noteId ? state.notes[noteId] : undefined;
          const wsId = targetNote?.workspaceId ?? state.loadedWorkspaceId;

          if (!wsId) {
            return { activeNoteId: noteId };
          }

          return {
            activeNoteId: noteId,
            activeNoteIdByWorkspace: {
              ...state.activeNoteIdByWorkspace,
              [wsId]: noteId,
            },
          };
        });
      },

      setEditorMode: (editorMode) => {
        set({ editorMode });
      },

      toggleBacklinksOpen: () => {
        set((state) => ({ isBacklinksOpen: !state.isBacklinksOpen }));
      },

      createNote: (workspaceId, options: CreateMarkdownNoteOptions = {}) => {
        const folder = normalizeFolderPath(options.folder ?? "");
        const workspaceNotes = Object.values(get().notes).filter(
          (n): n is MarkdownNote =>
            n !== undefined && n.workspaceId === workspaceId,
        );
        const trimmedTitle = options.title?.trim();
        const title =
          trimmedTitle && trimmedTitle.length > 0
            ? trimmedTitle
            : getUniqueUntitledTitle(workspaceNotes, folder);
        const now = Date.now();
        const note: MarkdownNote = {
          id: generateMarkdownNoteId(),
          workspaceId,
          title,
          folder,
          content: options.content ?? "",
          isPinned: false,
          createdAt: now,
          updatedAt: now,
        };

        const shouldActivate = options.activate ?? true;

        set((state) => {
          const expanded = new Set(
            state.expandedFoldersByWorkspace[workspaceId] ?? [],
          );

          if (folder) {
            const parts = folder.split("/");
            let acc = "";

            for (const part of parts) {
              acc = acc ? `${acc}/${part}` : part;
              expanded.add(acc);
            }
          }

          return {
            notes: { ...state.notes, [note.id]: note },
            ...(shouldActivate
              ? {
                  activeNoteId: note.id,
                  activeNoteIdByWorkspace: {
                    ...state.activeNoteIdByWorkspace,
                    [workspaceId]: note.id,
                  },
                }
              : {}),
            expandedFoldersByWorkspace: {
              ...state.expandedFoldersByWorkspace,
              [workspaceId]: Array.from(expanded),
            },
          };
        });

        scheduleNoteSave(note, true);
        return note;
      },

      updateNoteContent: (
        noteId,
        content,
        options: UpdateMarkdownNoteOptions = {},
      ) => {
        const current = get().notes[noteId];
        if (!current || current.content === content) return;

        const updated: MarkdownNote = {
          ...current,
          content,
          updatedAt: Date.now(),
        };

        set((state) => ({
          notes: { ...state.notes, [noteId]: updated },
        }));

        scheduleNoteSave(updated, options.immediate);
      },

      renameNote: (
        noteId,
        newTitle,
        options: RenameMarkdownNoteOptions = {},
      ) => {
        const current = get().notes[noteId];
        const trimmed = newTitle.trim();
        if (!current || !trimmed || current.title === trimmed) return;

        const oldTitle = current.title;
        const oldFolder = current.folder;
        const shouldRewrite = options.updateWikilinks ?? true;
        const now = Date.now();
        const modifiedNotes: MarkdownNote[] = [];

        const updatedSelf: MarkdownNote = {
          ...current,
          title: trimmed,
          content: shouldRewrite
            ? rewriteWikilinksOnRename(
                current.content,
                { oldTitle, oldFolder },
                trimmed,
              )
            : current.content,
          updatedAt: now,
        };
        modifiedNotes.push(updatedSelf);

        set((state) => {
          const nextNotes: MarkdownNoteMap = {
            ...state.notes,
            [noteId]: updatedSelf,
          };

          if (shouldRewrite) {
            for (const other of Object.values(state.notes)) {
              if (
                !other ||
                other.id === noteId ||
                other.workspaceId !== current.workspaceId ||
                other.isDeleted
              ) {
                continue;
              }

              const rewritten = rewriteWikilinksOnRename(
                other.content,
                { oldTitle, oldFolder },
                trimmed,
              );

              if (rewritten !== other.content) {
                const updatedOther: MarkdownNote = {
                  ...other,
                  content: rewritten,
                  updatedAt: now,
                };
                nextNotes[other.id] = updatedOther;
                modifiedNotes.push(updatedOther);
              }
            }
          }

          return { notes: nextNotes };
        });

        for (const modified of modifiedNotes) {
          scheduleNoteSave(modified, true);
        }
      },

      moveNoteToFolder: (noteId, folder) => {
        const current = get().notes[noteId];
        if (!current) return;

        const cleanFolder = normalizeFolderPath(folder);
        if (current.folder === cleanFolder) return;

        const updated: MarkdownNote = {
          ...current,
          folder: cleanFolder,
          updatedAt: Date.now(),
        };

        set((state) => ({
          notes: { ...state.notes, [noteId]: updated },
        }));

        scheduleNoteSave(updated, true);
      },

      togglePinNote: (noteId) => {
        const current = get().notes[noteId];
        if (!current) return;

        const updated: MarkdownNote = {
          ...current,
          isPinned: !current.isPinned,
          updatedAt: Date.now(),
        };

        set((state) => ({
          notes: { ...state.notes, [noteId]: updated },
        }));

        scheduleNoteSave(updated, true);
      },

      deleteNote: (noteId, options: MarkdownMutationOptions = {}) => {
        const target = get().notes[noteId];
        if (!target) return;

        cancelPendingSave(noteId);

        set((state) => {
          const nextNotes = { ...state.notes };
          Reflect.deleteProperty(nextNotes, noteId);

          const isDeletingActive = state.activeNoteId === noteId;
          const nextActive = isDeletingActive
            ? pickNextActiveNoteId(nextNotes, target.workspaceId)
            : state.activeNoteId;

          return {
            notes: nextNotes,
            activeNoteId: nextActive,
            activeNoteIdByWorkspace: {
              ...state.activeNoteIdByWorkspace,
              [target.workspaceId]:
                state.activeNoteIdByWorkspace[target.workspaceId] === noteId
                  ? nextActive
                  : (state.activeNoteIdByWorkspace[target.workspaceId] ?? null),
            },
          };
        });

        if (!options.skipPersistence) {
          void storage.deleteMarkdownNote?.(noteId);
        }
      },

      createFolder: (workspaceId, rawPath) => {
        const cleanPath = normalizeFolderPath(rawPath);
        if (!cleanPath) return "";

        set((state) => {
          const existingExplicit =
            state.explicitFoldersByWorkspace[workspaceId] ?? [];
          const existingExpanded =
            state.expandedFoldersByWorkspace[workspaceId] ?? [];

          const nextExplicit = existingExplicit.includes(cleanPath)
            ? existingExplicit
            : [...existingExplicit, cleanPath];

          const expandedSet = new Set(existingExpanded);
          let acc = "";

          for (const part of cleanPath.split("/")) {
            acc = acc ? `${acc}/${part}` : part;
            expandedSet.add(acc);
          }

          return {
            explicitFoldersByWorkspace: {
              ...state.explicitFoldersByWorkspace,
              [workspaceId]: nextExplicit,
            },
            expandedFoldersByWorkspace: {
              ...state.expandedFoldersByWorkspace,
              [workspaceId]: Array.from(expandedSet),
            },
          };
        });

        return cleanPath;
      },

      renameFolder: (workspaceId, oldPathRaw, newPathRaw) => {
        const oldPath = normalizeFolderPath(oldPathRaw);
        const newPath = normalizeFolderPath(newPathRaw);
        if (!oldPath || oldPath === newPath) return;

        const now = Date.now();
        const changedNotes: MarkdownNote[] = [];

        set((state) => {
          const nextNotes: MarkdownNoteMap = { ...state.notes };

          for (const note of Object.values(state.notes)) {
            if (note?.workspaceId !== workspaceId || note.isDeleted) {
              continue;
            }

            const nextFolder = replaceFolderPrefix(
              note.folder,
              oldPath,
              newPath,
            );

            if (nextFolder !== note.folder) {
              const updated: MarkdownNote = {
                ...note,
                folder: nextFolder,
                updatedAt: now,
              };
              nextNotes[note.id] = updated;
              changedNotes.push(updated);
            }
          }

          const remapList = (items: string[] = []): string[] =>
            Array.from(
              new Set(
                items
                  .map((p) => replaceFolderPrefix(p, oldPath, newPath))
                  .filter(Boolean),
              ),
            );

          return {
            notes: nextNotes,
            explicitFoldersByWorkspace: {
              ...state.explicitFoldersByWorkspace,
              [workspaceId]: remapList(
                state.explicitFoldersByWorkspace[workspaceId],
              ),
            },
            expandedFoldersByWorkspace: {
              ...state.expandedFoldersByWorkspace,
              [workspaceId]: remapList(
                state.expandedFoldersByWorkspace[workspaceId],
              ),
            },
          };
        });

        for (const note of changedNotes) {
          scheduleNoteSave(note, true);
        }
      },

      deleteFolder: (
        workspaceId,
        folderPathRaw,
        mode: DeleteFolderMode = "move_to_root",
      ) => {
        const folderPath = normalizeFolderPath(folderPathRaw);
        if (!folderPath) return;

        const matchesFolder = (candidate: string): boolean =>
          candidate === folderPath || candidate.startsWith(`${folderPath}/`);

        const now = Date.now();
        const updatedNotes: MarkdownNote[] = [];
        const deletedNoteIds: string[] = [];

        set((state) => {
          const nextNotes: MarkdownNoteMap = { ...state.notes };

          for (const note of Object.values(state.notes)) {
            if (note?.workspaceId !== workspaceId || note.isDeleted) {
              continue;
            }

            if (!matchesFolder(normalizeFolderPath(note.folder))) continue;

            if (mode === "delete_notes") {
              cancelPendingSave(note.id);
              Reflect.deleteProperty(nextNotes, note.id);
              deletedNoteIds.push(note.id);
            } else {
              const updated: MarkdownNote = {
                ...note,
                folder: "",
                updatedAt: now,
              };
              nextNotes[note.id] = updated;
              updatedNotes.push(updated);
            }
          }

          const nextExplicit = (
            state.explicitFoldersByWorkspace[workspaceId] ?? []
          ).filter((f) => !matchesFolder(normalizeFolderPath(f)));

          const nextExpanded = (
            state.expandedFoldersByWorkspace[workspaceId] ?? []
          ).filter((f) => !matchesFolder(normalizeFolderPath(f)));

          const nextActive =
            state.activeNoteId && !nextNotes[state.activeNoteId]
              ? pickNextActiveNoteId(nextNotes, workspaceId)
              : state.activeNoteId;

          return {
            notes: nextNotes,
            activeNoteId: nextActive,
            explicitFoldersByWorkspace: {
              ...state.explicitFoldersByWorkspace,
              [workspaceId]: nextExplicit,
            },
            expandedFoldersByWorkspace: {
              ...state.expandedFoldersByWorkspace,
              [workspaceId]: nextExpanded,
            },
          };
        });

        for (const note of updatedNotes) {
          scheduleNoteSave(note, true);
        }

        for (const id of deletedNoteIds) {
          void storage.deleteMarkdownNote?.(id);
        }
      },

      toggleFolderExpanded: (workspaceId, folderPathRaw) => {
        const folderPath = normalizeFolderPath(folderPathRaw);
        if (!folderPath) return;

        set((state) => {
          const current = state.expandedFoldersByWorkspace[workspaceId] ?? [];
          const exists = current.includes(folderPath);
          const next = exists
            ? current.filter((p) => p !== folderPath)
            : [...current, folderPath];

          return {
            expandedFoldersByWorkspace: {
              ...state.expandedFoldersByWorkspace,
              [workspaceId]: next,
            },
          };
        });
      },

      openOrCreateByWikilink: (workspaceId, target, currentFolder = "") => {
        const workspaceNotes = Object.values(get().notes).filter(
          (n): n is MarkdownNote =>
            n !== undefined && n.workspaceId === workspaceId && !n.isDeleted,
        );

        const resolved = resolveWikilinkTarget(
          target,
          workspaceNotes,
          currentFolder,
        );

        if (resolved) {
          get().setActiveNoteId(resolved.id);
          return resolved;
        }

        const cleaned = target
          .replaceAll("\\", "/")
          .replace(/\.md$/i, "")
          .trim()
          .replace(/^\/+|\/+$/g, "");
        const lastSlash = cleaned.lastIndexOf("/");
        const parsedFolder =
          lastSlash >= 0
            ? normalizeFolderPath(cleaned.slice(0, lastSlash))
            : normalizeFolderPath(currentFolder);
        const parsedTitle =
          (lastSlash >= 0 ? cleaned.slice(lastSlash + 1) : cleaned).trim() ||
          "Untitled";

        return get().createNote(workspaceId, {
          title: parsedTitle,
          folder: parsedFolder,
          content: `# ${parsedTitle}\n\n`,
        });
      },

      upsertNoteFromRemote: (note) => {
        cancelPendingSave(note.id);
        set((state) => ({
          notes: {
            ...state.notes,
            [note.id]: {
              ...note,
              folder: normalizeFolderPath(note.folder),
            },
          },
        }));
      },

      removeNoteFromRemote: (noteId) => {
        get().deleteNote(noteId, { skipPersistence: true });
      },

      flushPendingSaves: async () => {
        await flushAllPendingSaves();
      },
    }),
    {
      name: "yaad-markdown-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        editorMode: state.editorMode,
        isBacklinksOpen: state.isBacklinksOpen,
        activeNoteIdByWorkspace: state.activeNoteIdByWorkspace,
        explicitFoldersByWorkspace: state.explicitFoldersByWorkspace,
        expandedFoldersByWorkspace: state.expandedFoldersByWorkspace,
      }),
    },
  ),
);
