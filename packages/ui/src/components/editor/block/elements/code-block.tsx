/* eslint-disable @typescript-eslint/no-unnecessary-condition */
"use client";

import type {
  CodeBlockProperties,
  DocumentBlock,
} from "@yaad/core/types/document";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { bundledLanguages, codeToHtml } from "shiki";

import { useEditorPageIdContext } from "@/context/use-editor-context";
import { useDocumentStore } from "@/hooks/editor/use-document-store-ui";
import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

import { EditableContent } from "../editable-content";

interface CodeBlockProps {
  block: DocumentBlock<CodeBlockProperties>;
}

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "typescript",
  typescript: "typescript",
  js: "javascript",
  javascript: "javascript",
  jsx: "jsx",
  tsx: "tsx",
  html: "html",
  htm: "html",
  css: "css",
  json: "json",
  rs: "rust",
  rust: "rust",
};

const DISPLAY_LABELS: Record<string, string> = {
  Ts: "TypeScript",
  Js: "JavaScript",
  Html: "HTML",
  Css: "CSS",
  Json: "JSON",
  Rs: "Rust",
};

function formatLanguageLabel(language: string) {
  const normalized = language
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());

  return DISPLAY_LABELS[normalized] ?? normalized;
}

const LANGUAGE_KEYS = Object.keys(bundledLanguages ?? {}).sort((a, b) =>
  a.localeCompare(b),
);
const LANGUAGE_SET = new Set(LANGUAGE_KEYS);
const LANGUAGE_OPTIONS = LANGUAGE_KEYS.map((value) => ({
  value,
  label: formatLanguageLabel(value),
}));

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeLanguage(language: string) {
  const normalized = language.toLowerCase();

  return (
    LANGUAGE_ALIASES[normalized] ??
    (LANGUAGE_SET.has(normalized) ? normalized : "typescript")
  );
}

export function CodeBlock({ block }: CodeBlockProps) {
  const { t } = useTranslation("editor");
  const updateBlockProperties = useDocumentStore(
    (state) => state.updateBlockProperties,
  );
  const pageId = useEditorPageIdContext();
  const deleteBlock = useDocumentStore((state) => state.deleteBlock);

  const text = block.properties?.title?.[0]?.text ?? "";
  const language = normalizeLanguage(
    block.properties?.language ?? "typescript",
  );
  const [highlightedHtml, setHighlightedHtml] = useState("");

  useEffect(() => {
    if (!text) return;

    let isMounted = true;

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const html = await codeToHtml(text, {
            lang: language,
            theme: "github-dark",
          });

          if (isMounted) {
            setHighlightedHtml(html);
          }
        } catch {
          if (isMounted) {
            setHighlightedHtml(`<pre><code>${escapeHtml(text)}</code></pre>`);
          }
        }
      })();
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [language, text]);

  const effectiveHighlightedHtml = text ? highlightedHtml : "";

  return (
    <div
      className={cn(
        styles.menuDark,
        "my-2 w-full overflow-hidden rounded-lg border border-border font-mono text-sm",
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-xs text-background select-none">
        <select
          value={language}
          onChange={(e) =>
            void updateBlockProperties(block.id, pageId, {
              language: e.target.value,
            })
          }
          className="cursor-pointer border-none bg-transparent text-background outline-none"
        >
          {LANGUAGE_OPTIONS.map((option) => (
            <option
              key={option.value}
              value={option.value}
              className="bg-background text-foreground"
            >
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative overflow-x-auto p-3">
        {effectiveHighlightedHtml ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-x-auto p-3"
            dangerouslySetInnerHTML={{ __html: effectiveHighlightedHtml }}
          />
        ) : null}

        <EditableContent
          html={text}
          placeholder={t("codePlaceholder")}
          className="relative z-10 min-h-[24px] w-full bg-transparent font-mono text-sm/relaxed text-transparent caret-background selection:bg-white/15"
          onChange={(newText: string) =>
            void updateBlockProperties(block.id, pageId, {
              title: [{ text: newText }],
            })
          }
          onEnter={() => {
            // Shift+Enter handles multiline inside code
          }}
          onBackspaceEmpty={() => {
            void deleteBlock(block.id);
          }}
        />
      </div>
    </div>
  );
}
