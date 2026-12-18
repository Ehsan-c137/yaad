import type { Extension } from "@codemirror/state";

import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

export function createMarkdownTheme(isDark: boolean): Extension {
  const editorTheme = EditorView.theme(
    {
      "&": {
        height: "100%",
        backgroundColor: "transparent",
        color: "var(--foreground)",
        fontFamily: "var(--font-sans)",
        fontSize: "15px",
        lineHeight: "1.7",
      },
      "&.cm-focused": {
        outline: "none",
      },
      ".cm-scroller": {
        overflow: "auto",
        fontFamily: "inherit",
        padding:
          "var(--md-scroller-pt, 1.25rem) var(--md-scroller-px, 1.5rem) var(--md-scroller-pb, 6rem)",
      },
      ".cm-content": {
        maxWidth: "760px",
        margin: "0 auto",
        caretColor: "var(--primary)",
        padding: "0.25rem 0",
      },
      ".cm-line": {
        padding: "1px 2px",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--primary)",
        borderLeftWidth: "2px",
      },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
        {
          backgroundColor: isDark
            ? "oklch(0.68 0.19 264 / 0.28)"
            : "oklch(0.58 0.22 264 / 0.16)",
        },
      ".cm-activeLine": {
        backgroundColor: isDark
          ? "oklch(1 0 0 / 0.025)"
          : "oklch(0 0 0 / 0.02)",
        borderRadius: "4px",
      },
      ".cm-gutters": {
        display: "none",
      },
      ".cm-placeholder": {
        color: "var(--muted-foreground)",
        opacity: "0.7",
      },
      ".cm-tooltip": {
        backgroundColor: "var(--popover)",
        color: "var(--popover-foreground)",
        border: "1px solid var(--border)",
        borderRadius: "12px",
        boxShadow: "0 10px 30px oklch(0 0 0 / 0.14)",
        overflow: "hidden",
      },
      ".cm-tooltip-autocomplete ul li": {
        padding: "6px 10px",
        fontSize: "13px",
      },
      ".cm-tooltip-autocomplete ul li[aria-selected]": {
        backgroundColor: "var(--accent)",
        color: "var(--accent-foreground)",
      },
      ".cm-completionDetail": {
        color: "var(--muted-foreground)",
        fontSize: "11px",
        marginLeft: "8px",
        fontStyle: "normal",
      },

      /* --- Obsidian Live Preview Decorations --- */
      ".cm-md-h1": {
        fontSize: "1.875rem",
        fontWeight: "700",
        lineHeight: "1.28",
        letterSpacing: "-0.02em",
        paddingTop: "0.5rem",
        paddingBottom: "0.15rem",
      },
      ".cm-md-h2": {
        fontSize: "1.45rem",
        fontWeight: "650",
        lineHeight: "1.34",
        letterSpacing: "-0.015em",
        paddingTop: "0.4rem",
        paddingBottom: "0.1rem",
      },
      ".cm-md-h3": {
        fontSize: "1.2rem",
        fontWeight: "600",
        lineHeight: "1.4",
        paddingTop: "0.3rem",
      },
      ".cm-md-h4, .cm-md-h5, .cm-md-h6": {
        fontSize: "1.02rem",
        fontWeight: "600",
        color: "var(--muted-foreground)",
      },
      ".cm-md-syntax": {
        color: "var(--muted-foreground)",
        opacity: "0.65",
        fontFamily: "var(--font-mono)",
        fontSize: "0.88em",
      },
      ".cm-md-bold": {
        fontWeight: "700",
      },
      ".cm-md-italic": {
        fontStyle: "italic",
      },
      ".cm-md-strike": {
        textDecoration: "line-through",
        opacity: "0.75",
      },
      ".cm-md-inline-code": {
        fontFamily: "var(--font-mono)",
        fontSize: "0.88em",
        backgroundColor: isDark
          ? "oklch(1 0 0 / 0.08)"
          : "oklch(0 0 0 / 0.055)",
        padding: "1px 5px",
        borderRadius: "5px",
        color: isDark ? "oklch(0.84 0.12 340)" : "oklch(0.5 0.18 350)",
      },
      ".cm-md-codeblock-line": {
        fontFamily: "var(--font-mono)",
        fontSize: "0.86em",
        lineHeight: "1.55",
        backgroundColor: isDark
          ? "oklch(1 0 0 / 0.045)"
          : "oklch(0 0 0 / 0.035)",
        paddingLeft: "0.85rem",
        paddingRight: "0.85rem",
      },
      ".cm-md-codeblock-start": {
        borderTopLeftRadius: "8px",
        borderTopRightRadius: "8px",
        paddingTop: "0.45rem",
      },
      ".cm-md-codeblock-end": {
        borderBottomLeftRadius: "8px",
        borderBottomRightRadius: "8px",
        paddingBottom: "0.45rem",
      },
      ".cm-md-blockquote": {
        borderLeft: "3px solid var(--primary)",
        paddingLeft: "0.9rem",
        color: "var(--muted-foreground)",
        fontStyle: "italic",
      },
      ".cm-md-frontmatter-line": {
        fontFamily: "var(--font-mono)",
        fontSize: "0.82em",
        color: "var(--muted-foreground)",
        backgroundColor: isDark
          ? "oklch(1 0 0 / 0.03)"
          : "oklch(0 0 0 / 0.025)",
        paddingLeft: "0.65rem",
        paddingRight: "0.65rem",
      },
      ".cm-md-wikilink": {
        color: "var(--primary)",
        textDecoration: "underline",
        textDecorationColor: isDark
          ? "oklch(0.68 0.19 264 / 0.45)"
          : "oklch(0.58 0.22 264 / 0.35)",
        textUnderlineOffset: "3px",
        cursor: "pointer",
        fontWeight: "500",
        borderRadius: "4px",
        padding: "0 2px",
      },
      ".cm-md-wikilink:hover": {
        backgroundColor: isDark
          ? "oklch(0.68 0.19 264 / 0.15)"
          : "oklch(0.58 0.22 264 / 0.09)",
      },
      ".cm-md-wikilink-unresolved": {
        color: isDark ? "oklch(0.75 0.15 264)" : "oklch(0.55 0.16 264)",
        opacity: "0.78",
        textDecoration: "underline",
        textDecorationStyle: "dashed",
        textUnderlineOffset: "3px",
        cursor: "pointer",
      },
      ".cm-md-wikilink-editing": {
        backgroundColor: isDark
          ? "oklch(0.68 0.19 264 / 0.12)"
          : "oklch(0.58 0.22 264 / 0.08)",
        borderRadius: "4px",
        color: "var(--primary)",
      },
      ".cm-md-link-text": {
        color: "var(--primary)",
        textDecoration: "underline",
        textUnderlineOffset: "3px",
        cursor: "pointer",
      },
      ".cm-md-tag": {
        display: "inline",
        fontSize: "0.86em",
        fontWeight: "500",
        color: isDark ? "oklch(0.78 0.13 210)" : "oklch(0.46 0.15 230)",
        backgroundColor: isDark
          ? "oklch(0.78 0.13 210 / 0.14)"
          : "oklch(0.58 0.18 230 / 0.1)",
        padding: "1px 6px",
        borderRadius: "999px",
      },
      ".cm-md-bullet": {
        color: "var(--muted-foreground)",
        fontWeight: "600",
        marginRight: "0.35rem",
        userSelect: "none",
      },
      ".cm-md-checkbox": {
        accentColor: "var(--primary)",
        width: "14px",
        height: "14px",
        verticalAlign: "-2px",
        marginRight: "0.45rem",
        cursor: "pointer",
        borderRadius: "4px",
      },
      ".cm-md-hr": {
        display: "inline-block",
        width: "100%",
        height: "1px",
        backgroundColor: "var(--border)",
        verticalAlign: "middle",
        margin: "0.65rem 0",
      },
      ".cm-panels": {
        backgroundColor: "var(--card)",
        color: "var(--foreground)",
        borderTop: "1px solid var(--border)",
      },
      ".cm-searchMatch": {
        backgroundColor: isDark
          ? "oklch(0.8 0.16 85 / 0.25)"
          : "oklch(0.88 0.18 90 / 0.45)",
        borderRadius: "2px",
      },
    },
    { dark: isDark },
  );

  const highlightStyle = HighlightStyle.define([
    { tag: tags.heading, fontWeight: "700", color: "var(--foreground)" },
    { tag: tags.strong, fontWeight: "700" },
    { tag: tags.emphasis, fontStyle: "italic" },
    { tag: tags.strikethrough, textDecoration: "line-through" },
    {
      tag: tags.monospace,
      fontFamily: "var(--font-mono)",
    },
    {
      tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
      color: "var(--muted-foreground)",
    },
    {
      tag: [tags.link, tags.url],
      color: "var(--primary)",
    },
    {
      tag: tags.quote,
      color: "var(--muted-foreground)",
      fontStyle: "italic",
    },
  ]);

  return [editorTheme, syntaxHighlighting(highlightStyle)];
}
