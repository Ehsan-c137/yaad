import type { MarkdownNote } from "@yaad/core/types/markdown";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { ROUTES } from "@yaad/core/constants/routes";
import { DEFAULT_WORKSPACE } from "@yaad/core/constants/workspace";
import { copyTextToClipboard } from "@yaad/core/lib/clipboard";
import {
  buildBacklinksIndex,
  buildOutgoingLinks,
  extractInlineTags,
} from "@yaad/core/lib/markdown/markdown-links";
import { useMarkdownStore } from "@yaad/core/store/use-markdown-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import {
  FilePlus,
  FileText,
  Folder,
  Hash,
  Link2,
  Sparkles,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { useMediaQuery } from "@/hooks/use-media-query";
import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

import type { MarkdownEditorHandle } from "./markdown-live-editor";

import { MarkdownEditorToolbar } from "./markdown-editor-toolbar";
import { downloadMarkdownFile } from "./markdown-export";
import { MarkdownInspector } from "./markdown-inspector";
import { MarkdownLiveEditor } from "./markdown-live-editor";

interface MarkdownWorkspaceProps {
  workspaceId?: string;
  noteId?: string;
}

function isActiveWorkspaceNote(
  note: MarkdownNote | undefined,
  workspaceId: string,
): note is MarkdownNote {
  if (!note) return false;
  return note.workspaceId === workspaceId && !note.isDeleted;
}

const AI_STARTER_TEMPLATE = `---
tags: [ai, context]
---

# System Context

Write clean Markdown with live preview and link notes together using \`[[wikilinks]]\`.

## Instructions
- Keep prompts modular by linking shared context like [[Style Guide]]
- Use tasks to track prompt iterations:
  - [ ] Refine constraints and output format
  - [x] Link reusable references

> Tip: Type \`[[\` anywhere to autocomplete and link another note.
`;

export function MarkdownWorkspace({
  workspaceId: propWorkspaceId,
  noteId: propNoteId,
}: MarkdownWorkspaceProps) {
  const { t } = useTranslation(["markdown", "common"]);
  const navigate = useNavigate();
  const params = useParams<{ workspaceId?: string; noteId?: string }>();
  const storeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const isCompactViewport = useMediaQuery("(max-width: 1023px)");
  const [mobileInspectorNoteId, setMobileInspectorNoteId] = useState<
    string | null
  >(null);

  const workspaceId =
    propWorkspaceId ??
    params.workspaceId ??
    storeWorkspaceId ??
    DEFAULT_WORKSPACE;
  const routeNoteId = propNoteId ?? params.noteId;

  const notesMap = useMarkdownStore((s) => s.notes);
  const activeNoteId = useMarkdownStore((s) => s.activeNoteId);
  const loadedWorkspaceId = useMarkdownStore((s) => s.loadedWorkspaceId);
  const hasHydrated = useMarkdownStore((s) => s.hasHydrated);
  const editorMode = useMarkdownStore((s) => s.editorMode);
  const isBacklinksOpen = useMarkdownStore((s) => s.isBacklinksOpen);

  const loadWorkspaceMarkdownNotes = useMarkdownStore(
    (s) => s.loadWorkspaceMarkdownNotes,
  );
  const setActiveNoteId = useMarkdownStore((s) => s.setActiveNoteId);
  const setEditorMode = useMarkdownStore((s) => s.setEditorMode);
  const toggleBacklinksOpen = useMarkdownStore((s) => s.toggleBacklinksOpen);
  const createNote = useMarkdownStore((s) => s.createNote);
  const updateNoteContent = useMarkdownStore((s) => s.updateNoteContent);
  const renameNote = useMarkdownStore((s) => s.renameNote);
  const openOrCreateByWikilink = useMarkdownStore(
    (s) => s.openOrCreateByWikilink,
  );
  const flushPendingSaves = useMarkdownStore((s) => s.flushPendingSaves);

  const editorRef = useRef<MarkdownEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (workspaceId && loadedWorkspaceId !== workspaceId) {
      void loadWorkspaceMarkdownNotes(workspaceId);
    }
  }, [workspaceId, loadedWorkspaceId, loadWorkspaceMarkdownNotes]);

  useEffect(() => {
    return () => {
      void flushPendingSaves();
    };
  }, [flushPendingSaves]);

  const workspaceNotes = useMemo(
    () =>
      Object.values(notesMap).filter((n) =>
        isActiveWorkspaceNote(n, workspaceId),
      ),
    [notesMap, workspaceId],
  );

  const notesVersionKey = useMemo(
    () =>
      workspaceNotes
        .map((n) => `${n.id}:${n.folder}/${n.title}`)
        .sort()
        .join("|"),
    [workspaceNotes],
  );

  // Sync URL :noteId -> store activeNoteId
  useEffect(() => {
    if (!hasHydrated || loadedWorkspaceId !== workspaceId) return;

    if (routeNoteId && notesMap[routeNoteId]?.workspaceId === workspaceId) {
      if (activeNoteId !== routeNoteId) {
        setActiveNoteId(routeNoteId);
      }

      return;
    }

    if (
      !routeNoteId &&
      activeNoteId &&
      notesMap[activeNoteId]?.workspaceId === workspaceId
    ) {
      void navigate(
        `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}/${activeNoteId}`,
        { replace: true },
      );
    }
  }, [
    hasHydrated,
    loadedWorkspaceId,
    workspaceId,
    routeNoteId,
    notesMap,
    activeNoteId,
    setActiveNoteId,
    navigate,
  ]);

  const currentNote = useMemo(() => {
    const candidateId = routeNoteId ?? activeNoteId;
    const found = candidateId ? notesMap[candidateId] : undefined;
    return found?.workspaceId === workspaceId && !found.isDeleted
      ? found
      : undefined;
  }, [routeNoteId, activeNoteId, notesMap, workspaceId]);

  const [titleDraft, setTitleDraft] = useState(currentNote?.title ?? "");

  useEffect(() => {
    setTitleDraft(currentNote?.title ?? "");
  }, [currentNote?.id, currentNote?.title]);

  const backlinksIndex = useMemo(
    () => buildBacklinksIndex(workspaceNotes),
    [workspaceNotes],
  );

  const currentBacklinks = useMemo(
    () => (currentNote ? (backlinksIndex.get(currentNote.id) ?? []) : []),
    [backlinksIndex, currentNote],
  );

  const outgoingLinks = useMemo(
    () => (currentNote ? buildOutgoingLinks(currentNote, workspaceNotes) : []),
    [currentNote, workspaceNotes],
  );

  const tags = useMemo(
    () => (currentNote ? extractInlineTags(currentNote.content) : []),
    [currentNote],
  );

  const getWorkspaceNotes = useCallback(() => {
    return Object.values(useMarkdownStore.getState().notes).filter((n) =>
      isActiveWorkspaceNote(n, workspaceId),
    );
  }, [workspaceId]);

  const handleSelectNote = useCallback(
    (targetNoteId: string) => {
      setActiveNoteId(targetNoteId);
      void navigate(
        `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}/${targetNoteId}`,
      );
    },
    [setActiveNoteId, navigate, workspaceId],
  );

  const handleNavigateWikilink = useCallback(
    (target: string, heading?: string) => {
      if (!target && heading && currentNote) {
        const line = currentNote.content
          .split("\n")
          .findIndex((ln) => ln.toLowerCase().includes(heading.toLowerCase()));

        if (line >= 0) {
          editorRef.current?.scrollToLine(line + 1);
        }

        return;
      }

      const targetNote = openOrCreateByWikilink(
        workspaceId,
        target,
        currentNote?.folder ?? "",
      );

      void navigate(
        `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}/${targetNote.id}`,
      );

      if (heading) {
        setTimeout(() => {
          const idx = targetNote.content
            .split("\n")
            .findIndex((ln) =>
              ln.toLowerCase().includes(heading.toLowerCase()),
            );

          if (idx >= 0) {
            editorRef.current?.scrollToLine(idx + 1);
          }
        }, 40);
      }
    },
    [currentNote, openOrCreateByWikilink, workspaceId, navigate],
  );

  const handleCreateNote = (content = "", title?: string) => {
    const note = createNote(workspaceId, { title, content });
    void navigate(
      `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}/${note.id}`,
    );
  };

  const handleCreateStarterNotes = () => {
    createNote(workspaceId, {
      title: "Style Guide",
      content:
        "# Style Guide\n\n- Be concise and direct.\n- Reference this note from [[System Context]].\n",
      activate: false,
    });
    const main = createNote(workspaceId, {
      title: "System Context",
      content: AI_STARTER_TEMPLATE,
      activate: true,
    });
    void navigate(
      `/${ROUTES.workspace}/${workspaceId}/${ROUTES.markdown}/${main.id}`,
    );
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    let lastCreatedId: string | null = null;

    for (const file of files) {
      const text = await file.text();
      const title =
        file.name.replace(/\.(?:markdown|md|txt)$/i, "") || "Untitled";
      const created = createNote(workspaceId, { title, content: text });
      lastCreatedId = created.id;
    }

    toast.success(t("markdown:importedCount", { count: files.length }));

    if (lastCreatedId) {
      handleSelectNote(lastCreatedId);
    }
  };

  const commitTitleRename = () => {
    if (!currentNote) return;
    const trimmed = titleDraft.trim();

    if (!trimmed) {
      setTitleDraft(currentNote.title);
      return;
    }

    if (trimmed !== currentNote.title) {
      renameNote(currentNote.id, trimmed);
    }
  };

  if (!currentNote) {
    return (
      <div className="flex size-full flex-col items-center justify-center p-6 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-border/60 bg-muted/40">
          <FileText className="size-7 text-primary" strokeWidth={1.5} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("markdown:emptyStateTitle")}
        </h1>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {t("markdown:emptyStateDesc")}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button type="button" onClick={() => handleCreateNote("")}>
            <FilePlus className="size-4" />
            <span>{t("markdown:newNote")}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleCreateStarterNotes}
          >
            <Sparkles className="size-4" />
            <span>{t("markdown:createStarterNote")}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-4" />
            <span>{t("markdown:importMarkdown")}</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            multiple
            className="hidden"
            onChange={(e) => void handleImportFiles(e)}
          />
        </div>
      </div>
    );
  }

  const isMobileInspectorOpen = mobileInspectorNoteId === currentNote.id;
  const effectiveInspectorOpen = isCompactViewport
    ? isMobileInspectorOpen
    : isBacklinksOpen;

  const handleToggleInspector = () => {
    if (isCompactViewport) {
      setMobileInspectorNoteId((prev) =>
        prev === currentNote.id ? null : currentNote.id,
      );
      return;
    }

    toggleBacklinksOpen();
  };

  return (
    <div className="flex size-full min-h-0 flex-col overflow-hidden">
      {/* Note Title Header */}
      <div className="flex flex-col gap-0.5 border-b border-border/40 px-3 pt-2 pb-1.5 sm:gap-1 sm:px-6 sm:pt-3 sm:pb-2.5">
        {currentNote.folder ? (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <Folder className="size-3.5" />
            <span>{currentNote.folder}</span>
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitleRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.currentTarget.blur();
                editorRef.current?.focus();
              } else if (e.key === "Escape") {
                setTitleDraft(currentNote.title);
                e.currentTarget.blur();
              }
            }}
            placeholder={t("common:untitled")}
            aria-label={t("markdown:noteTitle")}
            className="h-auto border-transparent bg-transparent px-0 py-0.5 text-lg font-bold tracking-tight shadow-none hover:border-transparent hover:bg-transparent focus-visible:border-transparent focus-visible:bg-transparent focus-visible:ring-0 sm:text-2xl"
          />
        </div>
      </div>

      {/* Editor Toolbar */}
      <MarkdownEditorToolbar
        editorRef={editorRef}
        mode={editorMode}
        isInspectorOpen={effectiveInspectorOpen}
        backlinkCount={currentBacklinks.length}
        onModeChange={setEditorMode}
        onToggleInspector={handleToggleInspector}
        onCopyMarkdown={async () => {
          await copyTextToClipboard(currentNote.content);
          toast.success(t("markdown:copiedMarkdownToast"));
        }}
        onExportMarkdown={() =>
          downloadMarkdownFile(currentNote.title, currentNote.content)
        }
      />

      {/* Editor + Inspector Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden [--md-scroller-pb:7.5rem] [--md-scroller-pt:0.875rem] [--md-scroller-px:1rem] sm:[--md-scroller-pb:6rem] sm:[--md-scroller-pt:1.25rem] sm:[--md-scroller-px:1.5rem]">
          <MarkdownLiveEditor
            ref={editorRef}
            noteId={currentNote.id}
            folder={currentNote.folder}
            content={currentNote.content}
            notesVersionKey={notesVersionKey}
            mode={editorMode}
            placeholderText={t("markdown:editorPlaceholder")}
            getNotes={getWorkspaceNotes}
            onChange={(nextContent) =>
              updateNoteContent(currentNote.id, nextContent)
            }
            onNavigateWikilink={handleNavigateWikilink}
          />
        </div>

        {!isCompactViewport && isBacklinksOpen ? (
          <MarkdownInspector
            note={currentNote}
            backlinks={currentBacklinks}
            outgoingLinks={outgoingLinks}
            tags={tags}
            onSelectNote={handleSelectNote}
            onOpenWikilink={handleNavigateWikilink}
            onScrollToLine={(line) => editorRef.current?.scrollToLine(line)}
          />
        ) : null}

        {isCompactViewport && !isMobileInspectorOpen ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileInspectorNoteId(currentNote.id)}
            aria-label={t("markdown:backlinksAndTags")}
            title={t("markdown:backlinksAndTags")}
            className={cn(
              styles.menu,
              "absolute inset-e-3 bottom-[calc(max(1rem,calc(0.75rem+env(safe-area-inset-bottom,0px)))+68px)] z-20 flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground shadow-lg transition-transform hover:scale-[1.02] active:scale-95 md:inset-e-4 md:bottom-4",
            )}
          >
            <Link2 className="size-3.5 text-primary" strokeWidth={1.75} />
            <span>{currentBacklinks.length}</span>
            {tags.length > 0 ? (
              <>
                <span className="h-3 w-px bg-border/60" />
                <Hash className="size-3.5 text-primary" strokeWidth={1.75} />
                <span>{tags.length}</span>
              </>
            ) : null}
          </Button>
        ) : null}

        {isCompactViewport && isMobileInspectorOpen ? (
          <>
            <button
              type="button"
              aria-label={t("common:close")}
              onClick={() => setMobileInspectorNoteId(null)}
              className="absolute inset-0 z-20 bg-black/20 backdrop-blur-[1px]"
            />
            <div
              className={cn(
                styles.menu,
                "absolute inset-x-3 bottom-[calc(max(1rem,calc(0.75rem+env(safe-area-inset-bottom,0px)))+68px)] z-30 flex max-h-[62dvh] flex-col overflow-hidden rounded-2xl shadow-2xl sm:inset-s-auto sm:inset-e-4 sm:w-80 md:bottom-4 md:max-h-[min(32rem,calc(100%-2rem))]",
              )}
            >
              <MarkdownInspector
                variant="floating"
                note={currentNote}
                backlinks={currentBacklinks}
                outgoingLinks={outgoingLinks}
                tags={tags}
                onClose={() => setMobileInspectorNoteId(null)}
                onSelectNote={(noteId) => {
                  setMobileInspectorNoteId(null);
                  handleSelectNote(noteId);
                }}
                onOpenWikilink={(target, heading) => {
                  setMobileInspectorNoteId(null);
                  handleNavigateWikilink(target, heading);
                }}
                onScrollToLine={(line) => {
                  setMobileInspectorNoteId(null);
                  editorRef.current?.scrollToLine(line);
                }}
              />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
