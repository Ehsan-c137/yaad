import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import type { MarkdownNote } from "@yaad/core/types/markdown";

import { autocompletion } from "@codemirror/autocomplete";
import { getNoteDisplayPath } from "@yaad/core/lib/markdown/markdown-links";

export function createWikilinkAutocomplete(
  getNotes: () => readonly MarkdownNote[],
  getActiveNoteId: () => string | null,
): Extension {
  const completionSource = (
    context: CompletionContext,
  ): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos);
    const textBefore = line.text.slice(0, context.pos - line.from);
    const openIdx = textBefore.lastIndexOf("[[");

    if (openIdx === -1) return null;

    const afterOpen = textBefore.slice(openIdx + 2);

    // Bail out if link is already closed or entered alias/heading section
    if (afterOpen.includes("]]") || afterOpen.includes("|")) {
      return null;
    }

    const from = line.from + openIdx + 2;
    const textAfter = line.text.slice(context.pos - line.from);
    const hasClosingBrackets = textAfter.startsWith("]]");
    const to = hasClosingBrackets ? context.pos + 2 : context.pos;

    const activeNoteId = getActiveNoteId();
    const notes = getNotes().filter((n) => !n.isDeleted);
    const query = afterOpen.trim().toLowerCase();

    const options: Completion[] = notes
      .filter((note) => {
        if (!query) return true;
        const displayPath = getNoteDisplayPath(note).toLowerCase();
        return (
          note.title.toLowerCase().includes(query) ||
          displayPath.includes(query)
        );
      })
      .sort((a, b) => {
        if (a.id === activeNoteId) return 1;
        if (b.id === activeNoteId) return -1;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 25)
      .map((note) => {
        const target = note.folder ? getNoteDisplayPath(note) : note.title;
        return {
          label: note.title || "Untitled",
          detail: note.folder || "Root",
          type: "text",
          apply: `${target}]]`,
        };
      });

    if (options.length === 0 && afterOpen.trim().length > 0) {
      const cleanName = afterOpen.trim();
      options.push({
        label: cleanName,
        detail: "Create new note",
        type: "keyword",
        apply: `${cleanName}]]`,
      });
    }

    if (options.length === 0) return null;

    return {
      from,
      to,
      options,
      filter: false,
    };
  };

  return autocompletion({
    override: [completionSource],
    activateOnTyping: true,
    icons: false,
  });
}
