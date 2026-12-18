import type { MarkdownEditorMode } from "@yaad/core/types/markdown";

import { Button } from "@ui/button";
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  Code2,
  Copy,
  Download,
  Eye,
  Heading2,
  Italic,
  Link2,
  PanelRight,
  Quote,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import type { MarkdownEditorHandle } from "./markdown-live-editor";

interface MarkdownEditorToolbarProps {
  editorRef: React.RefObject<MarkdownEditorHandle | null>;
  mode: MarkdownEditorMode;
  isInspectorOpen: boolean;
  backlinkCount: number;
  onModeChange: (mode: MarkdownEditorMode) => void;
  onToggleInspector: () => void;
  onCopyMarkdown: () => Promise<void> | void;
  onExportMarkdown: () => void;
}

export function MarkdownEditorToolbar({
  editorRef,
  mode,
  isInspectorOpen,
  backlinkCount,
  onModeChange,
  onToggleInspector,
  onCopyMarkdown,
  onExportMarkdown,
}: MarkdownEditorToolbarProps) {
  const { t } = useTranslation("markdown");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await onCopyMarkdown();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex flex-nowrap items-center justify-between gap-1.5 border-b border-border/50 px-2.5 py-1 sm:gap-2 sm:px-5 sm:py-1.5">
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatHeading")}
          aria-label={t("formatHeading")}
          onClick={() => editorRef.current?.toggleLinePrefix("## ")}
        >
          <Heading2 className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatBold")}
          aria-label={t("formatBold")}
          onClick={() => editorRef.current?.wrapSelection("**")}
        >
          <Bold className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatItalic")}
          aria-label={t("formatItalic")}
          onClick={() => editorRef.current?.wrapSelection("*")}
        >
          <Italic className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatCode")}
          aria-label={t("formatCode")}
          onClick={() => editorRef.current?.wrapSelection("`")}
        >
          <Code className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatQuote")}
          aria-label={t("formatQuote")}
          onClick={() => editorRef.current?.toggleLinePrefix("> ")}
        >
          <Quote className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("formatTask")}
          aria-label={t("formatTask")}
          onClick={() => editorRef.current?.toggleLinePrefix("- [ ] ")}
        >
          <CheckSquare className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title={t("insertWikilink")}
          aria-label={t("insertWikilink")}
          onClick={() => editorRef.current?.wrapSelection("[[", "]]")}
        >
          <Link2 className="size-3.5" strokeWidth={1.75} />
        </Button>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <div
          role="group"
          aria-label={t("editorMode")}
          className="inline-flex items-center rounded-xl border border-border/50 bg-muted/50 p-0.5"
        >
          <button
            type="button"
            onClick={() => onModeChange("live")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium transition-colors sm:px-2 sm:text-xs",
              mode === "live"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Eye className="size-3" strokeWidth={1.75} />
            <span>{t("livePreview")}</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange("source")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium transition-colors sm:px-2 sm:text-xs",
              mode === "source"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Code2 className="size-3" strokeWidth={1.75} />
            <span>{t("sourceMode")}</span>
          </button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => void handleCopy()}
          title={t("copyMarkdown")}
          aria-label={t("copyMarkdown")}
          className="text-muted-foreground hover:text-foreground"
        >
          {copied ? (
            <Check className="size-3.5 text-emerald-500" strokeWidth={1.75} />
          ) : (
            <Copy className="size-3.5" strokeWidth={1.75} />
          )}
          <span className="hidden sm:inline">
            {copied ? t("copied") : t("copy")}
          </span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onExportMarkdown}
          title={t("exportMarkdown")}
          aria-label={t("exportMarkdown")}
          className="text-muted-foreground hover:text-foreground"
        >
          <Download className="size-3.5" strokeWidth={1.75} />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onToggleInspector}
          title={t("toggleInspector")}
          aria-label={t("toggleInspector")}
          aria-pressed={isInspectorOpen}
          className={cn(
            "text-muted-foreground hover:text-foreground",
            isInspectorOpen && "bg-muted text-foreground",
          )}
        >
          <PanelRight className="size-3.5" strokeWidth={1.75} />
          {backlinkCount > 0 ? (
            <span className="rounded-full bg-primary/12 px-1.5 text-[10px] font-semibold text-primary">
              {backlinkCount}
            </span>
          ) : null}
        </Button>
      </div>
    </div>
  );
}
