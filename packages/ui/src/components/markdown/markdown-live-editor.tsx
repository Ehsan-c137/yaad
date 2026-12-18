import type {
  MarkdownEditorMode,
  MarkdownNote,
} from "@yaad/core/types/markdown";

import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { searchKeymap } from "@codemirror/search";
import { Compartment, EditorSelection, EditorState } from "@codemirror/state";
import {
  placeholder as cmPlaceholder,
  EditorView,
  keymap,
} from "@codemirror/view";
import { GFM } from "@lezer/markdown";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";

import { useTheme } from "@/hooks/use-theme";

import {
  createLivePreviewExtension,
  refreshLivePreviewEffect,
} from "./cm-live-preview";
import { createMarkdownTheme } from "./cm-theme";
import { createWikilinkAutocomplete } from "./cm-wikilink-autocomplete";

export interface MarkdownEditorHandle {
  focus: () => void;
  scrollToLine: (lineNumber: number) => void;
  wrapSelection: (prefix: string, suffix?: string) => void;
  toggleLinePrefix: (prefix: string) => void;
  insertText: (snippet: string) => void;
}

interface MarkdownLiveEditorProps {
  ref?: React.Ref<MarkdownEditorHandle>;
  noteId: string;
  folder: string;
  content: string;
  notesVersionKey: string;
  mode: MarkdownEditorMode;
  placeholderText: string;
  getNotes: () => readonly MarkdownNote[];
  onChange: (nextContent: string) => void;
  onNavigateWikilink: (target: string, heading?: string) => void;
}

export function MarkdownLiveEditor({
  ref,
  noteId,
  folder,
  content,
  notesVersionKey,
  mode,
  placeholderText,
  getNotes,
  onChange,
  onNavigateWikilink,
}: MarkdownLiveEditorProps) {
  const isDark = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  const latestRef = useRef({
    noteId,
    folder,
    content,
    isDark,
    mode,
    placeholderText,
    onChange,
    onNavigateWikilink,
    getNotes,
  });

  useLayoutEffect(() => {
    latestRef.current = {
      noteId,
      folder,
      content,
      isDark,
      mode,
      placeholderText,
      onChange,
      onNavigateWikilink,
      getNotes,
    };
  });

  const prevNoteIdRef = useRef(noteId);
  const lastEmittedRef = useRef<{ noteId: string; content: string }>({
    noteId,
    content,
  });
  const isApplyingExternalUpdateRef = useRef(false);

  const compartmentsRef = useRef<{
    theme: Compartment;
    livePreview: Compartment;
    placeholder: Compartment;
  } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        viewRef.current?.focus();
      },
      scrollToLine: (lineNumber: number) => {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
        const line = view.state.doc.line(clamped);
        view.dispatch({
          selection: EditorSelection.cursor(line.from),
          effects: EditorView.scrollIntoView(line.from, { y: "center" }),
        });
        view.focus();
      },
      wrapSelection: (prefix: string, suffix = prefix) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        const selected = view.state.doc.sliceString(from, to);
        const insert = `${prefix}${selected}${suffix}`;
        const cursorStart = from + prefix.length;
        const cursorEnd = cursorStart + selected.length;

        view.dispatch({
          changes: { from, to, insert },
          selection: EditorSelection.range(cursorStart, cursorEnd),
        });
        view.focus();
      },
      toggleLinePrefix: (prefix: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from } = view.state.selection.main;
        const line = view.state.doc.lineAt(from);

        if (line.text.startsWith(prefix)) {
          view.dispatch({
            changes: {
              from: line.from,
              to: line.from + prefix.length,
              insert: "",
            },
          });
        } else {
          view.dispatch({
            changes: { from: line.from, to: line.from, insert: prefix },
            selection: EditorSelection.cursor(from + prefix.length),
          });
        }

        view.focus();
      },
      insertText: (snippet: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: snippet },
          selection: EditorSelection.cursor(from + snippet.length),
        });
        view.focus();
      },
    }),
    [],
  );

  // Mount CodeMirror EditorView once per component lifetime; dynamic updates flow via compartments
  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const comps = {
      theme: new Compartment(),
      livePreview: new Compartment(),
      placeholder: new Compartment(),
    };
    compartmentsRef.current = comps;

    const initial = latestRef.current;

    const liveExtension = createLivePreviewExtension({
      getNotes: () => latestRef.current.getNotes(),
      getCurrentFolder: () => latestRef.current.folder,
      onNavigateWikilink: (target, heading) => {
        latestRef.current.onNavigateWikilink(target, heading);
      },
    });

    const state = EditorState.create({
      doc: initial.content,
      extensions: [
        history(),
        indentOnInput(),
        bracketMatching(),
        EditorView.lineWrapping,
        markdown({
          base: markdownLanguage,
          extensions: [GFM],
        }),
        createWikilinkAutocomplete(
          () => latestRef.current.getNotes(),
          () => latestRef.current.noteId,
        ),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        comps.theme.of(createMarkdownTheme(initial.isDark)),
        comps.livePreview.of(initial.mode === "live" ? liveExtension : []),
        comps.placeholder.of(cmPlaceholder(initial.placeholderText)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isApplyingExternalUpdateRef.current) {
            const nextDoc = update.state.doc.toString();
            lastEmittedRef.current = {
              noteId: latestRef.current.noteId,
              content: nextDoc,
            };
            latestRef.current.onChange(nextDoc);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
      compartmentsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    const comps = compartmentsRef.current;
    if (!view || !comps) return;

    view.dispatch({
      effects: comps.theme.reconfigure(createMarkdownTheme(isDark)),
    });
  }, [isDark]);

  useEffect(() => {
    const view = viewRef.current;
    const comps = compartmentsRef.current;
    if (!view || !comps) return;

    const liveExtension = createLivePreviewExtension({
      getNotes: () => latestRef.current.getNotes(),
      getCurrentFolder: () => latestRef.current.folder,
      onNavigateWikilink: (target, heading) => {
        latestRef.current.onNavigateWikilink(target, heading);
      },
    });

    view.dispatch({
      effects: comps.livePreview.reconfigure(
        mode === "live" ? liveExtension : [],
      ),
    });
  }, [mode]);

  useEffect(() => {
    const view = viewRef.current;
    const comps = compartmentsRef.current;
    if (!view || !comps) return;

    view.dispatch({
      effects: comps.placeholder.reconfigure(cmPlaceholder(placeholderText)),
    });
  }, [placeholderText]);

  // Refresh resolved/unresolved wikilink decorations when workspace notes change
  useEffect(() => {
    const view = viewRef.current;
    if (!view || mode !== "live") return;

    view.dispatch({
      effects: refreshLivePreviewEffect.of(null),
    });
  }, [notesVersionKey, mode]);

  // Sync note switch or external/remote content update without clobbering active typing
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const didNoteChange = prevNoteIdRef.current !== noteId;
    prevNoteIdRef.current = noteId;

    const currentDoc = view.state.doc.toString();

    if (didNoteChange) {
      lastEmittedRef.current = { noteId, content };

      if (currentDoc !== content) {
        isApplyingExternalUpdateRef.current = true;

        try {
          view.dispatch({
            changes: { from: 0, to: currentDoc.length, insert: content },
            selection: EditorSelection.cursor(0),
          });
        } finally {
          isApplyingExternalUpdateRef.current = false;
        }
      }

      return;
    }

    const isLaggingEcho =
      lastEmittedRef.current.noteId === noteId &&
      lastEmittedRef.current.content === content;

    if (!isLaggingEcho && currentDoc !== content) {
      lastEmittedRef.current = { noteId, content };
      isApplyingExternalUpdateRef.current = true;

      try {
        const anchor = Math.min(
          view.state.selection.main.anchor,
          content.length,
        );
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: content },
          selection: EditorSelection.cursor(anchor),
        });
      } finally {
        isApplyingExternalUpdateRef.current = false;
      }
    }
  }, [noteId, content]);

  return (
    <div
      ref={containerRef}
      data-testid="markdown-live-editor"
      className="h-full min-h-0 w-full flex-1 overflow-hidden"
    />
  );
}
