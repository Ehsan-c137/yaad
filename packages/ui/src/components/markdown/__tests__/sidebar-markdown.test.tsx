import type { StorageAdapter } from "@yaad/core/lib/storage/types";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { setStorageAdapter } from "@yaad/core/lib/storage/storage-provider";
import { useMarkdownStore } from "@yaad/core/store/use-markdown-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMediaQuery } from "@/hooks/use-media-query";

import { SidebarMarkdown } from "../sidebar-markdown";

vi.mock("@/hooks/use-media-query");
vi.mock("@/hooks/sidebar/use-sidebar-toggle", () => ({
  useSidebarToggle: () => vi.fn(),
}));

describe("SidebarMarkdown", () => {
  let mockAdapter: StorageAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useMediaQuery).mockReturnValue(false);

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
      getMarkdownNotes: vi.fn().mockResolvedValue([
        {
          id: "md_root",
          workspaceId: "ws_1",
          title: "Prompt Guide",
          folder: "",
          content: "# Prompt Guide",
          isPinned: false,
          createdAt: 1,
          updatedAt: 10,
        },
        {
          id: "md_nested",
          workspaceId: "ws_1",
          title: "System Rules",
          folder: "agents",
          content: "# System Rules",
          isPinned: false,
          createdAt: 2,
          updatedAt: 20,
        },
      ]),
      saveMarkdownNote: vi.fn().mockResolvedValue(undefined),
      deleteMarkdownNote: vi.fn().mockResolvedValue(undefined),
    };
    setStorageAdapter(mockAdapter);

    useWorkspaceStore.setState({ activeWorkspaceId: "ws_1" });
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

  function renderSidebar(initialEntry = "/workspace/ws_1/markdown/md_root") {
    return render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/workspace/:workspaceId/markdown/:noteId?"
            element={<SidebarMarkdown />}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("opens Pages-style popover dropdown for note items and runs actions", async () => {
    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });

    const noteOptionsButtons = screen.getAllByRole("button", {
      name: "Note Options",
    });
    expect(noteOptionsButtons.length).toBeGreaterThan(0);

    fireEvent.click(noteOptionsButtons[0]);

    const pinButton = await screen.findByRole("button", { name: "Pin note" });
    const popoverContainer = pinButton.closest(".menu");
    expect(popoverContainer).not.toBeNull();
    expect(popoverContainer?.className).toContain("w-56");
    expect(popoverContainer?.className).toContain("rounded-2xl");

    expect(screen.getByRole("button", { name: "Rename note" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Move to folder" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Export .md" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDefined();

    fireEvent.click(pinButton);

    await waitFor(() => {
      expect(useMarkdownStore.getState().notes.md_root?.isPinned).toBe(true);
    });
  });

  it("opens Pages-style popover dropdown for folders and triggers rename dialog", async () => {
    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("agents")).toBeDefined();
    });

    const folderOptionsButton = screen.getByRole("button", {
      name: "Folder Options",
    });
    fireEvent.click(folderOptionsButton);

    const newNoteHereButton = await screen.findByRole("button", {
      name: "New note in folder",
    });
    expect(newNoteHereButton.closest(".menu")).not.toBeNull();

    const renameFolderButton = screen.getByRole("button", {
      name: "Rename folder",
    });
    fireEvent.click(renameFolderButton);

    await waitFor(() => {
      expect(screen.getByDisplayValue("agents")).toBeDefined();
    });
  });

  it("renders mobile drawer options menu when viewport matches mobile media query", async () => {
    vi.mocked(useMediaQuery).mockImplementation((query) =>
      query.includes("640px"),
    );

    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });

    const noteOptionsButtons = screen.getAllByRole("button", {
      name: "Note Options",
    });
    const wrapper = noteOptionsButtons[0].parentElement;
    expect(wrapper?.className).not.toContain("opacity-0");

    fireEvent.click(noteOptionsButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Note Options" }),
      ).toBeDefined();
    });
    expect(screen.getByRole("button", { name: "Close" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Pin note" }).className,
    ).toContain("min-h-[44px]");
  });

  it("toggles folder expansion with aria-expanded and updates active note on selection", async () => {
    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });

    const promptButton = screen.getByRole("button", { name: "Prompt Guide" });
    expect(promptButton.getAttribute("aria-current")).toBe("page");

    const folderButton = screen.getByRole("button", { name: "agents" });
    expect(folderButton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("System Rules")).toBeNull();

    fireEvent.click(folderButton);

    expect(folderButton.getAttribute("aria-expanded")).toBe("true");
    const nestedNoteButton = screen.getByRole("button", {
      name: "System Rules",
    });

    fireEvent.click(nestedNoteButton);

    await waitFor(() => {
      expect(useMarkdownStore.getState().activeNoteId).toBe("md_nested");
    });
    expect(nestedNoteButton.getAttribute("aria-current")).toBe("page");
    expect(promptButton.getAttribute("aria-current")).toBeNull();

    fireEvent.click(folderButton);
    expect(folderButton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("System Rules")).toBeNull();
  });

  it("filters notes, auto-expands matching folders, and clears filter on Escape", async () => {
    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });

    const filterInput = screen.getByLabelText("Filter notes...");
    fireEvent.change(filterInput, { target: { value: "System" } });

    await waitFor(() => {
      expect(screen.getByText("System Rules")).toBeDefined();
    });
    expect(screen.queryByText("Prompt Guide")).toBeNull();

    fireEvent.change(filterInput, { target: { value: "no-such-note-xyz" } });
    await waitFor(() => {
      expect(screen.getByText("No matching notes.")).toBeDefined();
    });

    fireEvent.keyDown(filterInput, { key: "Escape" });
    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });
  });

  it("validates folder creation dialog input before saving", async () => {
    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Prompt Guide")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "New folder" }));

    const saveButton = await screen.findByRole("button", { name: "Save" });
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);

    const dialogInput = screen.getByPlaceholderText("Enter name...");
    fireEvent.change(dialogInput, { target: { value: "/" } });
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(dialogInput, { target: { value: "prompts/agents" } });
    expect((saveButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "prompts" })).toBeDefined();
    });
  });

  it("navigates away from a deleted active note when deleting its parent folder", async () => {
    renderSidebar("/workspace/ws_1/markdown/md_nested");

    await waitFor(() => {
      expect(screen.getByText("agents")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Folder Options" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete",
    });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(useMarkdownStore.getState().notes.md_nested).toBeUndefined();
    });
    await waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Prompt Guide" })
          .getAttribute("aria-current"),
      ).toBe("page");
    });
  });
});
