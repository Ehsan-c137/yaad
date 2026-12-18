import type { StorageAdapter } from "@yaad/core/lib/storage/types";
import type { MarkdownNote } from "@yaad/core/types/markdown";

import { setStorageAdapter } from "@yaad/core/lib/storage/storage-provider";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMarkdownStore } from "../use-markdown-store";

describe("useMarkdownStore", () => {
  let mockAdapter: StorageAdapter;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();

    const getMarkdownNotes = vi.fn().mockResolvedValue([]);
    const saveMarkdownNote = vi.fn().mockResolvedValue(undefined);
    const deleteMarkdownNote = vi.fn().mockResolvedValue(undefined);

    mockAdapter = {
      getWorkspaces: vi.fn().mockResolvedValue([]),
      saveWorkspace: vi.fn().mockResolvedValue(undefined),
      deleteWorkspace: vi.fn().mockResolvedValue(undefined),
      getWorkspaceTree: vi.fn().mockResolvedValue([]),
      saveWorkspaceTree: vi.fn().mockResolvedValue(undefined),
      getDocument: vi.fn().mockResolvedValue(null),
      saveDocument: vi.fn().mockResolvedValue(undefined),
      deleteDocument: vi.fn().mockResolvedValue(undefined),
      getBlob: vi.fn().mockResolvedValue(undefined),
      saveBlob: vi.fn().mockResolvedValue(undefined),
      removeBlob: vi.fn().mockResolvedValue(undefined),
      getMarkdownNotes,
      saveMarkdownNote,
      deleteMarkdownNote,
    };
    setStorageAdapter(mockAdapter);

    useMarkdownStore.setState({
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
    });
  });

  afterEach(async () => {
    await useMarkdownStore.getState().flushPendingSaves();
    vi.useRealTimers();
  });

  it("loads workspace notes and restores active note", async () => {
    const existing: MarkdownNote = {
      id: "md_1",
      workspaceId: "ws_1",
      title: "Prompting Guide",
      folder: "ai",
      content: "# Prompting Guide",
      createdAt: 100,
      updatedAt: 200,
    };

    vi.mocked(mockAdapter.getMarkdownNotes ?? vi.fn()).mockResolvedValueOnce([
      existing,
    ]);

    await useMarkdownStore.getState().loadWorkspaceMarkdownNotes("ws_1");

    const state = useMarkdownStore.getState();
    expect(state.hasHydrated).toBe(true);
    expect(state.activeNoteId).toBe("md_1");
    expect(state.notes.md_1?.title).toBe("Prompting Guide");
  });

  it("creates, debounces content updates, and cancels pending save on delete", () => {
    const note = useMarkdownStore
      .getState()
      .createNote("ws_1", { title: "Draft", content: "v1" });

    expect(mockAdapter.saveMarkdownNote).toHaveBeenCalledTimes(1);

    useMarkdownStore.getState().updateNoteContent(note.id, "v2");
    expect(useMarkdownStore.getState().notes[note.id]?.content).toBe("v2");
    expect(mockAdapter.saveMarkdownNote).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(350);
    expect(mockAdapter.saveMarkdownNote).toHaveBeenCalledTimes(2);
    expect(mockAdapter.saveMarkdownNote).toHaveBeenLastCalledWith(
      expect.objectContaining({ content: "v2" }),
    );

    // Deleting before debounce fires must cancel pending save
    useMarkdownStore.getState().updateNoteContent(note.id, "v3");
    useMarkdownStore.getState().deleteNote(note.id);
    vi.advanceTimersByTime(500);

    expect(mockAdapter.saveMarkdownNote).toHaveBeenCalledTimes(2);
    expect(mockAdapter.deleteMarkdownNote).toHaveBeenCalledWith(note.id);
    expect(useMarkdownStore.getState().notes[note.id]).toBeUndefined();
  });

  it("rewrites wikilinks across workspace notes when renaming a note", () => {
    const target = useMarkdownStore
      .getState()
      .createNote("ws_1", { title: "System Rules", folder: "ai" });
    const caller = useMarkdownStore.getState().createNote("ws_1", {
      title: "Agent",
      content: "Follow [[System Rules]] and [[ai/System Rules#Core|rules]].",
    });

    useMarkdownStore.getState().renameNote(target.id, "Base Rules");

    expect(useMarkdownStore.getState().notes[target.id]?.title).toBe(
      "Base Rules",
    );
    expect(useMarkdownStore.getState().notes[caller.id]?.content).toBe(
      "Follow [[Base Rules]] and [[ai/Base Rules#Core|rules]].",
    );
  });

  it("resolves or creates notes from wikilinks including folder paths", () => {
    const existing = useMarkdownStore
      .getState()
      .createNote("ws_1", { title: "Overview", folder: "" });

    const opened = useMarkdownStore
      .getState()
      .openOrCreateByWikilink("ws_1", "Overview");
    expect(opened.id).toBe(existing.id);

    const created = useMarkdownStore
      .getState()
      .openOrCreateByWikilink("ws_1", "prompts/Agent Persona");
    expect(created.folder).toBe("prompts");
    expect(created.title).toBe("Agent Persona");
    expect(created.content).toBe("# Agent Persona\n\n");
    expect(useMarkdownStore.getState().activeNoteId).toBe(created.id);
  });

  it("supports creating, renaming, and deleting folders cleanly", () => {
    useMarkdownStore.getState().createFolder("ws_1", "ai/prompts");
    const note = useMarkdownStore.getState().createNote("ws_1", {
      title: "Coder",
      folder: "ai/prompts",
    });

    useMarkdownStore.getState().renameFolder("ws_1", "ai", "llm");
    expect(useMarkdownStore.getState().notes[note.id]?.folder).toBe(
      "llm/prompts",
    );

    useMarkdownStore.getState().deleteFolder("ws_1", "llm", "move_to_root");
    expect(useMarkdownStore.getState().notes[note.id]?.folder).toBe("");
  });
});
