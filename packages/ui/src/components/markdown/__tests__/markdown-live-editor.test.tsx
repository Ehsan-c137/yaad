import type { MarkdownNote } from "@yaad/core/types/markdown";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MarkdownLiveEditor } from "../markdown-live-editor";

vi.mock("@/hooks/use-theme", () => ({
  useTheme: () => false,
}));

const sampleNotes: MarkdownNote[] = [
  {
    id: "md_1",
    workspaceId: "ws_1",
    title: "Current",
    folder: "",
    content: "",
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "md_2",
    workspaceId: "ws_1",
    title: "System Rules",
    folder: "",
    content: "# System Rules",
    createdAt: 1,
    updatedAt: 1,
  },
];

describe("MarkdownLiveEditor", () => {
  it("renders Live Preview hiding delimiters off-cursor and toggling to Source mode", async () => {
    const content = "\n# Heading\nUse **bold** and [[System Rules|Rules]].";
    const onChange = vi.fn<(nextContent: string) => void>();
    const onNavigateWikilink =
      vi.fn<(target: string, heading?: string) => void>();

    const { rerender } = render(
      <MarkdownLiveEditor
        noteId="md_1"
        folder=""
        content={content}
        notesVersionKey="1"
        mode="live"
        placeholderText="Write..."
        getNotes={() => sampleNotes}
        onChange={onChange}
        onNavigateWikilink={onNavigateWikilink}
      />,
    );

    const container = screen.getByTestId("markdown-live-editor");
    await waitFor(() => {
      expect(container.querySelector(".cm-editor")).toBeTruthy();
    });

    // Cursor defaults to line 1 (empty line), so Heading/Bold/Wikilink markers on lines 2-3 are hidden
    expect(container.querySelector(".cm-md-h1")).toBeTruthy();
    expect(container.querySelector(".cm-md-bold")?.textContent).toBe("bold");
    const wikiEl = container.querySelector<HTMLElement>(
      "[data-wikilink-target]",
    );
    expect(wikiEl).toBeTruthy();
    expect(wikiEl?.textContent).toBe("Rules");

    // Clicking a wikilink triggers navigation with target
    fireEvent.click(wikiEl!);
    expect(onNavigateWikilink).toHaveBeenCalledWith("System Rules", undefined);

    // Switching to raw source mode restores raw Markdown text inside the DOM
    rerender(
      <MarkdownLiveEditor
        noteId="md_1"
        folder=""
        content={content}
        notesVersionKey="1"
        mode="source"
        placeholderText="Write..."
        getNotes={() => sampleNotes}
        onChange={onChange}
        onNavigateWikilink={onNavigateWikilink}
      />,
    );

    await waitFor(() => {
      expect(container.textContent).toContain("# Heading");
      expect(container.textContent).toContain("**bold**");
      expect(container.textContent).toContain("[[System Rules|Rules]]");
    });
  });
});
