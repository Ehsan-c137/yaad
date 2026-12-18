import type {
  BacklinkEntry,
  MarkdownHeading,
  MarkdownNote,
  OutgoingLinkEntry,
} from "@yaad/core/types/markdown";

import { Button } from "@ui/button";
import {
  extractHeadings,
  extractInlineTags,
} from "@yaad/core/lib/markdown/markdown-links";
import { ArrowUpRight, Hash, Link2, ListTree, X } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

interface MarkdownInspectorProps {
  note: MarkdownNote;
  backlinks: readonly BacklinkEntry[];
  outgoingLinks: readonly OutgoingLinkEntry[];
  tags?: readonly string[];
  variant?: "docked" | "floating";
  onClose?: () => void;
  onSelectNote: (noteId: string) => void;
  onOpenWikilink: (target: string, heading?: string) => void;
  onScrollToLine: (lineNumber: number) => void;
}

export function MarkdownInspector({
  note,
  backlinks,
  outgoingLinks,
  tags: propTags,
  variant = "docked",
  onClose,
  onSelectNote,
  onOpenWikilink,
  onScrollToLine,
}: MarkdownInspectorProps) {
  const { t } = useTranslation(["markdown", "common"]);
  const isFloating = variant === "floating";

  const headings: MarkdownHeading[] = useMemo(
    () => extractHeadings(note.content),
    [note.content],
  );

  const computedTags = useMemo(
    () => (propTags ? [] : extractInlineTags(note.content)),
    [propTags, note.content],
  );
  const resolvedTags = propTags ?? computedTags;

  const uniqueOutgoing = useMemo(() => {
    const seen = new Set<string>();
    return outgoingLinks.filter((entry) => {
      const key =
        `${entry.link.target}#${entry.link.heading ?? ""}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return Boolean(entry.link.target);
    });
  }, [outgoingLinks]);

  const tagsSection =
    resolvedTags.length > 0 ? (
      <section>
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          <Hash className="size-3.5" strokeWidth={1.75} />
          {t("markdown:tags")}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {resolvedTags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
            >
              #{tag}
            </span>
          ))}
        </div>
      </section>
    ) : null;

  return (
    <aside
      aria-label={
        isFloating
          ? t("markdown:backlinksAndTags")
          : t("markdown:inspectorPanel")
      }
      className={cn(
        "flex flex-col text-xs",
        isFloating
          ? "max-h-full min-h-0 w-full overflow-hidden"
          : "h-full w-68 shrink-0 overflow-y-auto border-s border-border/50 bg-muted/20 p-3.5",
      )}
    >
      {isFloating ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/40 px-3.5 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Link2 className="size-3.5 text-primary" strokeWidth={1.75} />
            {t("markdown:backlinksAndTags")}
          </span>
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onClose}
              aria-label={t("common:close")}
              className="size-6 rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "flex flex-col gap-5",
          isFloating && "scroll-fade min-h-0 flex-1 overflow-y-auto p-3.5",
        )}
      >
        {/* In floating mobile mode, surface tags right at the top for quick scanning */}
        {isFloating ? tagsSection : null}

        {/* Backlinks */}
        <section>
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <span className="flex items-center gap-1.5">
              <Link2 className="size-3.5" strokeWidth={1.75} />
              {t("markdown:backlinks")}
            </span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
              {backlinks.length}
            </span>
          </div>

          {backlinks.length === 0 ? (
            <p className="text-muted-foreground/80">
              {t("markdown:noBacklinks")}
            </p>
          ) : (
            <div className="space-y-2">
              {backlinks.map((entry) => (
                <div
                  key={entry.sourceNote.id}
                  className="rounded-xl border border-border/50 bg-background/70 p-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectNote(entry.sourceNote.id)}
                    className="mb-1 flex w-full items-center justify-between text-start font-medium text-foreground hover:text-primary"
                  >
                    <span className="truncate">
                      {entry.sourceNote.title || t("markdown:untitled")}
                    </span>
                    <span className="ms-2 shrink-0 text-[10px] text-muted-foreground">
                      {entry.matches.length}
                    </span>
                  </button>
                  <div className="space-y-1">
                    {entry.matches.slice(0, 3).map((match) => (
                      <button
                        key={`${entry.sourceNote.id}-${match.from}-${match.to}`}
                        type="button"
                        onClick={() => onSelectNote(entry.sourceNote.id)}
                        className="block w-full truncate rounded-md bg-muted/40 px-1.5 py-0.5 text-start text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <span className="me-1 font-mono text-[10px] opacity-70">
                          L{match.lineNumber}
                        </span>
                        {match.snippet}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Outgoing Links */}
        <section>
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <span className="flex items-center gap-1.5">
              <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
              {t("markdown:outgoingLinks")}
            </span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
              {uniqueOutgoing.length}
            </span>
          </div>

          {uniqueOutgoing.length === 0 ? (
            <p className="text-muted-foreground/80">
              {t("markdown:noOutgoingLinks")}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {uniqueOutgoing.map((entry) => {
                const isResolved = Boolean(entry.resolvedNote);
                return (
                  <button
                    key={`${entry.link.target}-${entry.link.from}`}
                    type="button"
                    onClick={() =>
                      onOpenWikilink(entry.link.target, entry.link.heading)
                    }
                    className={cn(
                      "flex items-center justify-between rounded-lg px-2 py-1 text-start transition-colors hover:bg-muted",
                      isResolved
                        ? "text-foreground"
                        : "text-muted-foreground italic",
                    )}
                  >
                    <span className="truncate">
                      {entry.link.alias ?? entry.link.target}
                    </span>
                    {!isResolved ? (
                      <span className="ms-1.5 shrink-0 text-[10px] text-primary">
                        {t("markdown:createBadge")}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Outline */}
        <section>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <ListTree className="size-3.5" strokeWidth={1.75} />
            {t("markdown:outline")}
          </div>

          {headings.length === 0 ? (
            <p className="text-muted-foreground/80">
              {t("markdown:noHeadings")}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {headings.map((h) => (
                <button
                  key={`${h.line}-${h.text}`}
                  type="button"
                  onClick={() => onScrollToLine(h.line)}
                  style={{ paddingInlineStart: `${(h.level - 1) * 10 + 6}px` }}
                  className="truncate rounded-md py-1 pe-2 text-start text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {h.text}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Tags (desktop docked mode) */}
        {!isFloating ? tagsSection : null}
      </div>
    </aside>
  );
}
