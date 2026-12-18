import type { MarkdownNote } from "@yaad/core/types/markdown";

import { describe, expect, it } from "vitest";

import {
  buildBacklinksIndex,
  buildFolderTree,
  buildOutgoingLinks,
  extractHeadings,
  extractInlineTags,
  getNoteDisplayPath,
  normalizeFolderPath,
  parseWikilinks,
  resolveWikilinkTarget,
  rewriteWikilinksOnRename,
  sanitizeMarkdownFilename,
} from "../markdown-links";

function makeNote(
  overrides: Partial<MarkdownNote> & { id: string; title: string },
): MarkdownNote {
  return {
    workspaceId: "ws_1",
    folder: "",
    content: "",
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe("markdown-links", () => {
  it("normalizes folder paths and formats display paths", () => {
    expect(normalizeFolderPath("  /prompts\\coding/../agents// ")).toBe(
      "prompts/coding/agents",
    );
    expect(
      getNoteDisplayPath({ folder: "/ai/prompts/", title: "System" }),
    ).toBe("ai/prompts/System");
    expect(getNoteDisplayPath({ folder: "", title: "Root" })).toBe("Root");
    expect(sanitizeMarkdownFilename('My: "Agent" / Guide?')).toBe(
      "My- -Agent- - Guide-.md",
    );
  });

  it("parses wikilinks with headings and aliases while ignoring code blocks and inline code", () => {
    const md = [
      "# Prompt",
      "Use [[System Rules]] and [[ai/Context#Memory|mem]].",
      "Inline `[[Ignored Inline]]` should not match.",
      "```markdown",
      "[[Ignored Fenced]]",
      "```",
      "Also [[#Local Section|Jump]].",
    ].join("\n");

    const links = parseWikilinks(md);

    expect(links).toHaveLength(3);
    expect(links[0]).toMatchObject({
      raw: "[[System Rules]]",
      target: "System Rules",
    });
    expect(links[0]?.heading).toBeUndefined();
    expect(links[0]?.alias).toBeUndefined();
    expect(links[1]).toMatchObject({
      target: "ai/Context",
      heading: "Memory",
      alias: "mem",
    });
    expect(links[2]).toMatchObject({
      target: "",
      heading: "Local Section",
      alias: "Jump",
    });
  });

  it("extracts inline tags and ATX headings outside code ranges", () => {
    const md = [
      "# Heading One",
      "Tags: #prompt #ai/agents and duplicate #PROMPT.",
      "Ignore https://example.com#hash and `#code-tag`.",
      "```bash",
      "# Not a heading",
      "#ignored-in-fence",
      "```",
      "## Sub Heading ##",
    ].join("\n");

    expect(extractInlineTags(md)).toEqual(["prompt", "ai/agents"]);
    expect(extractHeadings(md)).toEqual([
      { level: 1, text: "Heading One", line: 1 },
      { level: 2, text: "Sub Heading", line: 8 },
    ]);
  });

  it("resolves wikilinks preferring path, then sibling folder, then global title", () => {
    const rootNote = makeNote({
      id: "md_root",
      title: "Guide",
      folder: "",
      updatedAt: 10,
    });
    const siblingNote = makeNote({
      id: "md_sibling",
      title: "Guide",
      folder: "ai",
      updatedAt: 5,
    });
    const nestedNote = makeNote({
      id: "md_nested",
      title: "Context",
      folder: "ai/deep",
    });
    const deletedNote = makeNote({
      id: "md_deleted",
      title: "Deleted",
      isDeleted: true,
    });

    const notes = [rootNote, siblingNote, nestedNote, deletedNote];

    expect(resolveWikilinkTarget("ai/Guide", notes)?.id).toBe("md_sibling");
    expect(resolveWikilinkTarget("Guide", notes, "ai")?.id).toBe("md_sibling");
    expect(resolveWikilinkTarget("Guide", notes, "other")?.id).toBe("md_root");
    expect(resolveWikilinkTarget("Context.md", notes)?.id).toBe("md_nested");
    expect(resolveWikilinkTarget("Deleted", notes)).toBeUndefined();
  });

  it("builds backlinks index and outgoing links accurately", () => {
    const a = makeNote({
      id: "md_a",
      title: "Alpha",
      content: "Links to [[Beta]] and [[Missing]] and [[Alpha]].",
    });
    const b = makeNote({
      id: "md_b",
      title: "Beta",
      content: "Line 1\nReferences [[Alpha|A]] twice: [[Alpha]].",
    });
    const notes = [a, b];

    const outgoing = buildOutgoingLinks(a, notes);
    expect(outgoing.map((entry) => entry.resolvedNote?.id)).toEqual([
      "md_b",
      undefined,
      "md_a",
    ]);

    const backlinks = buildBacklinksIndex(notes);
    expect(backlinks.get("md_b")).toHaveLength(1);
    expect(backlinks.get("md_b")?.[0]?.sourceNote.id).toBe("md_a");
    expect(backlinks.get("md_a")?.[0]?.matches).toHaveLength(2);
    expect(backlinks.get("md_a")?.[0]?.matches[0]?.lineNumber).toBe(2);
  });

  it("rewrites wikilinks on rename without touching code blocks or aliases", () => {
    const md = [
      "See [[Old Name]] and [[ai/Old Name#Tips|read this]].",
      "Keep `[[Old Name]]` inside inline code.",
    ].join("\n");

    const updated = rewriteWikilinksOnRename(
      md,
      { oldTitle: "Old Name", oldFolder: "ai" },
      "New Name",
    );

    expect(updated).toBe(
      [
        "See [[New Name]] and [[ai/New Name#Tips|read this]].",
        "Keep `[[Old Name]]` inside inline code.",
      ].join("\n"),
    );
  });

  it("builds a sorted folder tree including explicit empty folders and pinned notes first", () => {
    const notes = [
      makeNote({ id: "1", title: "Zebra", folder: "prompts" }),
      makeNote({ id: "2", title: "Alpha", folder: "prompts", isPinned: true }),
      makeNote({ id: "3", title: "Beta", folder: "prompts" }),
      makeNote({ id: "4", title: "Root Note", folder: "" }),
      makeNote({ id: "5", title: "Gone", folder: "prompts", isDeleted: true }),
    ];

    const tree = buildFolderTree(notes, ["empty/nested"]);

    expect(tree.notes.map((n) => n.title)).toEqual(["Root Note"]);
    expect(tree.folders.map((f) => f.name)).toEqual(["empty", "prompts"]);
    expect(tree.folders[0]?.folders[0]?.name).toBe("nested");
    expect(tree.folders[1]?.notes.map((n) => n.title)).toEqual([
      "Alpha",
      "Beta",
      "Zebra",
    ]);
  });
});
