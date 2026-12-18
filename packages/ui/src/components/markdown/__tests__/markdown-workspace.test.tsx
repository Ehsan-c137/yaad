import type { StorageAdapter } from "@yaad/core/lib/storage/types";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { setStorageAdapter } from "@yaad/core/lib/storage/storage-provider";
import { useMarkdownStore } from "@yaad/core/store/use-markdown-store";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMediaQuery } from "@/hooks/use-media-query";

import { MarkdownWorkspace } from "../markdown-workspace";

vi.mock("@/hooks/use-theme", () => ({
  useTheme: () => false,
}));
vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: vi.fn(() => false),
}));

describe("MarkdownWorkspace", () => {
  let mockAdapter: StorageAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useMediaQuery).mockReturnValue(false);
    const getMarkdownNotes = vi.fn().mockResolvedValue([]);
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
      saveMarkdownNote: vi.fn().mockResolvedValue(undefined),
      deleteMarkdownNote: vi.fn().mockResolvedValue(undefined),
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

  it("shows empty state and creates a new note into the Live Preview editor", async () => {
    render(
      <MemoryRouter initialEntries={["/workspace/ws_1/markdown"]}>
        <Routes>
          <Route
            path="/workspace/:workspaceId/markdown/:noteId?"
            element={<MarkdownWorkspace />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Markdown Workspace")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /new note/i }));

    await waitFor(() => {
      expect(screen.getByTestId("markdown-live-editor")).toBeDefined();
    });
    expect(mockAdapter.saveMarkdownNote).toHaveBeenCalledTimes(1);
  });

  it("renders backlinks, outgoing links, and navigates or creates via wikilinks", async () => {
    vi.mocked(mockAdapter.getMarkdownNotes ?? vi.fn()).mockResolvedValueOnce([
      {
        id: "md_a",
        workspaceId: "ws_1",
        title: "Agent",
        folder: "",
        content: "\nFollow [[Rules]] and [[Missing Note]].",
        createdAt: 1,
        updatedAt: 10,
      },
      {
        id: "md_b",
        workspaceId: "ws_1",
        title: "Rules",
        folder: "",
        content: "\nLinked from [[Agent]].",
        createdAt: 1,
        updatedAt: 5,
      },
    ]);

    render(
      <MemoryRouter initialEntries={["/workspace/ws_1/markdown/md_a"]}>
        <Routes>
          <Route
            path="/workspace/:workspaceId/markdown/:noteId?"
            element={<MarkdownWorkspace />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Note title").getAttribute("value")).toBe(
        "Agent",
      );
    });

    // Backlinks and outgoing links both render in the inspector
    expect(screen.getByText("Outgoing links")).toBeDefined();
    const unresolvedLinkBtn = screen.getByRole("button", {
      name: /missing note/i,
    });
    expect(unresolvedLinkBtn).toBeDefined();

    // Clicking unresolved outgoing link creates and opens the new note
    fireEvent.click(unresolvedLinkBtn);

    await waitFor(() => {
      expect(screen.getByLabelText("Note title").getAttribute("value")).toBe(
        "Missing Note",
      );
    });
  });

  it("keeps mobile inspector collapsed by default and opens it as a floating overlay", async () => {
    vi.mocked(useMediaQuery).mockImplementation((query) =>
      query.includes("1023px"),
    );

    vi.mocked(mockAdapter.getMarkdownNotes ?? vi.fn()).mockResolvedValueOnce([
      {
        id: "md_a",
        workspaceId: "ws_1",
        title: "Agent",
        folder: "",
        content: "# Agent\n\nContext with #prompt and #skill.\n",
        createdAt: 1,
        updatedAt: 10,
      },
      {
        id: "md_b",
        workspaceId: "ws_1",
        title: "Rules",
        folder: "",
        content: "Links to [[Agent]].",
        createdAt: 2,
        updatedAt: 20,
      },
    ]);

    render(
      <MemoryRouter initialEntries={["/workspace/ws_1/markdown/md_a"]}>
        <Routes>
          <Route
            path="/workspace/:workspaceId/markdown/:noteId?"
            element={<MarkdownWorkspace />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Note title").getAttribute("value")).toBe(
        "Agent",
      );
    });

    // Inspector stays closed on mobile so zero editor space is consumed
    expect(screen.queryByRole("complementary")).toBeNull();

    // Floating trigger pill exposes backlink & tag counts
    const floatingTrigger = screen.getByRole("button", {
      name: "Backlinks & Tags",
    });
    expect(floatingTrigger.textContent).toContain("1");
    expect(floatingTrigger.textContent).toContain("2");

    fireEvent.click(floatingTrigger);

    // Floating glass panel appears with tags and backlinks
    const floatingAside = await screen.findByRole("complementary", {
      name: "Backlinks & Tags",
    });
    expect(floatingAside.parentElement?.className).toContain("menu");
    expect(floatingAside.parentElement?.className).toContain("rounded-2xl");
    expect(within(floatingAside).getByText("#prompt")).toBeDefined();
    expect(within(floatingAside).getByText("#skill")).toBeDefined();

    // Navigating via a backlink auto-closes the floating overlay
    fireEvent.click(
      within(floatingAside).getByRole("button", { name: /^Rules/ }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("complementary")).toBeNull();
    });
  });
});
