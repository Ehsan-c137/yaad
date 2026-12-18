import type { Extension, Text } from "@codemirror/state";
import type { DecorationSet, ViewUpdate } from "@codemirror/view";
import type { MarkdownNote } from "@yaad/core/types/markdown";

import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder, StateEffect } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
} from "@codemirror/view";
import { resolveWikilinkTarget } from "@yaad/core/lib/markdown/markdown-links";

export const refreshLivePreviewEffect = StateEffect.define();

const WIKILINK_REGEX = /\[\[([^\n\]|]+)(?:\|([^\n\]]+))?\]\]/g;
const INLINE_TAG_REGEX = /(?:^|[\s(])#(\p{L}[\w\p{L}\p{N}\-/]*)/gu;
const TASK_PREFIX_REGEX = /^[\t ]+\[ x\]/i;

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>;

interface DecoItem {
  from: number;
  to: number;
  deco: Decoration;
  isReplace?: boolean;
}

export interface LivePreviewConfig {
  getNotes: () => readonly MarkdownNote[];
  getCurrentFolder: () => string;
  onNavigateWikilink: (target: string, heading?: string) => void;
}

interface CollectContext {
  view: EditorView;
  doc: Text;
  selRanges: readonly { from: number; to: number }[];
  cursorLines: Set<number>;
  items: DecoItem[];
  decoratedCodeLines: Set<number>;
  decoratedQuoteLines: Set<number>;
  decoratedHeadingLines: Set<number>;
}

const HEADING_CLASS: Record<string, string> = {
  ATXHeading1: "cm-md-h1",
  ATXHeading2: "cm-md-h2",
  ATXHeading3: "cm-md-h3",
  ATXHeading4: "cm-md-h4",
  ATXHeading5: "cm-md-h5",
  ATXHeading6: "cm-md-h6",
};

const INLINE_WRAPPER_CLASS: Record<string, string> = {
  StrongEmphasis: "cm-md-bold",
  Emphasis: "cm-md-italic",
  Strikethrough: "cm-md-strike",
  InlineCode: "cm-md-inline-code",
};

class BulletWidget extends WidgetType {
  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "cm-md-bullet";
    span.textContent = "•";
    span.setAttribute("aria-hidden", "true");
    return span;
  }

  eq(): boolean {
    return true;
  }
}

class TaskCheckboxWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly pos: number,
  ) {
    super();
  }

  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = this.checked;
    input.className = "cm-md-checkbox";
    input.setAttribute("aria-label", "Toggle task");

    input.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();

      const slice = view.state.doc.sliceString(this.pos, this.pos + 3);
      if (!slice.startsWith("[") || !slice.endsWith("]")) return;

      const nextText = this.checked ? "[ ]" : "[x]";
      view.dispatch({
        changes: { from: this.pos, to: this.pos + 3, insert: nextText },
      });
    });

    return input;
  }

  eq(other: TaskCheckboxWidget): boolean {
    return this.checked === other.checked && this.pos === other.pos;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class HorizontalRuleWidget extends WidgetType {
  toDOM(): HTMLElement {
    const hr = document.createElement("span");
    hr.className = "cm-md-hr";
    hr.setAttribute("aria-hidden", "true");
    return hr;
  }

  eq(): boolean {
    return true;
  }
}

function getFrontmatterLineRange(
  doc: Text,
): { startLine: number; endLine: number } | null {
  if (doc.lines < 3) return null;
  if (doc.line(1).text.trim() !== "---") return null;

  const limit = Math.min(doc.lines, 80);

  for (let lineNum = 2; lineNum <= limit; lineNum += 1) {
    if (doc.line(lineNum).text.trim() === "---") {
      return { startLine: 1, endLine: lineNum };
    }
  }

  return null;
}

function isSelectionTouching(
  selectionRanges: readonly { from: number; to: number }[],
  from: number,
  to: number,
): boolean {
  return selectionRanges.some((sel) => sel.from <= to && sel.to >= from);
}

function isSameLine(doc: Text, from: number, to: number): boolean {
  return doc.lineAt(from).number === doc.lineAt(to).number;
}

function isInsideCodeNode(view: EditorView, pos: number): boolean {
  let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, 1);

  while (node) {
    if (
      node.name === "FencedCode" ||
      node.name === "CodeBlock" ||
      node.name === "InlineCode" ||
      node.name === "CodeText"
    ) {
      return true;
    }

    node = node.parent;
  }

  return false;
}

function pushSyntaxOrHide(
  ctx: CollectContext,
  opts: { from: number; to: number; reveal: boolean },
): void {
  const { from, to, reveal } = opts;

  if (reveal) {
    ctx.items.push({
      from,
      to,
      deco: Decoration.mark({ class: "cm-md-syntax" }),
    });
  } else if (isSameLine(ctx.doc, from, to)) {
    ctx.items.push({
      from,
      to,
      deco: Decoration.replace({}),
      isReplace: true,
    });
  }
}

function decorateLineRange(
  ctx: CollectContext,
  opts: {
    seenLines: Set<number>;
    from: number;
    to: number;
    classForLine: (lineNum: number, startLn: number, endLn: number) => string;
  },
): void {
  const { seenLines, from, to, classForLine } = opts;
  const startLn = ctx.doc.lineAt(from).number;
  const endLn = ctx.doc.lineAt(to).number;

  for (let ln = startLn; ln <= endLn; ln += 1) {
    if (seenLines.has(ln)) continue;
    seenLines.add(ln);

    const lineObj = ctx.doc.line(ln);
    ctx.items.push({
      from: lineObj.from,
      to: lineObj.from,
      deco: Decoration.line({ class: classForLine(ln, startLn, endLn) }),
    });
  }
}

function decorateHeadingOrBlockNode(
  ctx: CollectContext,
  node: { name: string; from: number; to: number; node: SyntaxNode },
): boolean {
  const { name, from, to } = node;
  const line = ctx.doc.lineAt(from);

  if (name in HEADING_CLASS) {
    if (!ctx.decoratedHeadingLines.has(line.number)) {
      ctx.decoratedHeadingLines.add(line.number);
      ctx.items.push({
        from: line.from,
        to: line.from,
        deco: Decoration.line({ class: HEADING_CLASS[name] }),
      });
    }

    return true;
  }

  if (name === "HeaderMark") {
    const parentName = node.node.parent?.name ?? "";

    if (parentName.startsWith("ATXHeading")) {
      const hasSpace = ctx.doc.sliceString(to, to + 1) === " ";
      const reveal = ctx.cursorLines.has(line.number);

      if (reveal || from === line.from) {
        pushSyntaxOrHide(ctx, {
          from,
          to: reveal || !hasSpace ? to : to + 1,
          reveal,
        });
      }
    }

    return true;
  }

  if (name === "FencedCode" || name === "CodeBlock") {
    decorateLineRange(ctx, {
      seenLines: ctx.decoratedCodeLines,
      from,
      to,
      classForLine: (ln, s, e) => {
        const classes = ["cm-md-codeblock-line"];
        if (ln === s) classes.push("cm-md-codeblock-start");
        if (ln === e) classes.push("cm-md-codeblock-end");
        return classes.join(" ");
      },
    });
    return true;
  }

  if (name === "Blockquote") {
    decorateLineRange(ctx, {
      seenLines: ctx.decoratedQuoteLines,
      from,
      to,
      classForLine: () => "cm-md-blockquote",
    });
    return true;
  }

  if (name === "QuoteMark") {
    const reveal = ctx.cursorLines.has(line.number);
    const hasSpace = ctx.doc.sliceString(to, to + 1) === " ";
    pushSyntaxOrHide(ctx, {
      from,
      to: reveal || !hasSpace ? to : to + 1,
      reveal,
    });
    return true;
  }

  return false;
}

function decorateInlineNode(
  ctx: CollectContext,
  node: { name: string; from: number; to: number; node: SyntaxNode },
): boolean {
  const { name, from, to } = node;

  if (name in INLINE_WRAPPER_CLASS) {
    ctx.items.push({
      from,
      to,
      deco: Decoration.mark({ class: INLINE_WRAPPER_CLASS[name] }),
    });
    return true;
  }

  if (
    name === "EmphasisMark" ||
    name === "StrikethroughMark" ||
    name === "CodeMark"
  ) {
    const { parent } = node.node;
    if (!parent) return true;

    if (parent.name === "FencedCode") {
      ctx.items.push({
        from,
        to,
        deco: Decoration.mark({ class: "cm-md-syntax" }),
      });
      return true;
    }

    const reveal = isSelectionTouching(ctx.selRanges, parent.from, parent.to);
    pushSyntaxOrHide(ctx, { from, to, reveal });
    return true;
  }

  return false;
}

function decorateListOrLinkNode(
  ctx: CollectContext,
  node: { name: string; from: number; to: number; node: SyntaxNode },
): void {
  const { name, from, to } = node;
  const line = ctx.doc.lineAt(from);

  if (name === "TaskMarker") {
    const slice = ctx.doc.sliceString(from, to);
    const isChecked =
      slice.length === 3 && (slice[1] === "x" || slice[1] === "X");

    if (!ctx.cursorLines.has(line.number) && isSameLine(ctx.doc, from, to)) {
      ctx.items.push({
        from,
        to,
        deco: Decoration.replace({
          widget: new TaskCheckboxWidget(isChecked, from),
        }),
        isReplace: true,
      });
    }

    return;
  }

  if (name === "ListMark") {
    const marker = ctx.doc.sliceString(from, to);
    const isBullet = marker === "-" || marker === "*" || marker === "+";
    if (!isBullet || ctx.cursorLines.has(line.number)) return;

    const rest = ctx.doc.sliceString(to, line.to);

    if (TASK_PREFIX_REGEX.test(rest)) {
      const hasSpace = ctx.doc.sliceString(to, to + 1) === " ";
      const hideTo = hasSpace ? to + 1 : to;

      if (isSameLine(ctx.doc, from, hideTo)) {
        ctx.items.push({
          from,
          to: hideTo,
          deco: Decoration.replace({}),
          isReplace: true,
        });
      }
    } else if (isSameLine(ctx.doc, from, to)) {
      ctx.items.push({
        from,
        to,
        deco: Decoration.replace({ widget: new BulletWidget() }),
        isReplace: true,
      });
    }

    return;
  }

  if (name === "HorizontalRule") {
    if (!ctx.cursorLines.has(line.number) && isSameLine(ctx.doc, from, to)) {
      ctx.items.push({
        from,
        to,
        deco: Decoration.replace({ widget: new HorizontalRuleWidget() }),
        isReplace: true,
      });
    }

    return;
  }

  if (name === "Link") {
    const touching = isSelectionTouching(ctx.selRanges, from, to);

    if (!touching && isSameLine(ctx.doc, from, to)) {
      const rawLink = ctx.doc.sliceString(from, to);
      const closeBracket = rawLink.indexOf("](");
      const urlNode = node.node.getChild("URL");
      const href = urlNode
        ? ctx.doc.sliceString(urlNode.from, urlNode.to)
        : undefined;

      if (closeBracket > 0) {
        ctx.items.push(
          {
            from,
            to: from + 1,
            deco: Decoration.replace({}),
            isReplace: true,
          },
          {
            from: from + 1,
            to: from + closeBracket,
            deco: Decoration.mark({
              class: "cm-md-link-text",
              attributes: href ? { "data-external-href": href } : undefined,
            }),
          },
          {
            from: from + closeBracket,
            to,
            deco: Decoration.replace({}),
            isReplace: true,
          },
        );
      }
    }
  }
}

function collectLineWikilinksAndTags(
  ctx: CollectContext,
  lineObj: { from: number; text: string },
  scope: { notes: readonly MarkdownNote[]; currentFolder: string },
): void {
  const { notes, currentFolder } = scope;
  const lineText = lineObj.text;

  if (lineText.includes("[[")) {
    const wikiRegex = new RegExp(WIKILINK_REGEX.source, "g");

    for (const match of lineText.matchAll(wikiRegex)) {
      const absFrom = lineObj.from + match.index;
      const absTo = absFrom + match[0].length;

      if (isInsideCodeNode(ctx.view, absFrom)) continue;

      const body = match[1];
      const alias = match[2] as string | undefined;
      const hashIdx = body.indexOf("#");
      const target = (hashIdx === -1 ? body : body.slice(0, hashIdx)).trim();
      const heading =
        hashIdx === -1
          ? undefined
          : body.slice(hashIdx + 1).trim() || undefined;

      if (!target && !heading) continue;

      const resolved = target
        ? resolveWikilinkTarget(target, notes, currentFolder)
        : undefined;
      const exists = !target || Boolean(resolved);
      const touching = isSelectionTouching(ctx.selRanges, absFrom, absTo);

      const attrs: Record<string, string> = {
        "data-wikilink-target": target,
        "data-wikilink-from": String(absFrom),
        "data-wikilink-to": String(absTo),
        title: exists
          ? `Open "${resolved?.title ?? heading ?? target}"`
          : `Create "${target}"`,
      };

      if (heading) {
        attrs["data-wikilink-heading"] = heading;
      }

      if (touching) {
        ctx.items.push({
          from: absFrom,
          to: absTo,
          deco: Decoration.mark({
            class: exists
              ? "cm-md-wikilink-editing"
              : "cm-md-wikilink-editing cm-md-wikilink-unresolved",
            attributes: attrs,
          }),
        });
        continue;
      }

      const linkClass = exists ? "cm-md-wikilink" : "cm-md-wikilink-unresolved";
      const visibleStart =
        alias !== undefined ? absFrom + match[0].indexOf("|") + 1 : absFrom + 2;
      const visibleEnd = absTo - 2;

      ctx.items.push(
        {
          from: absFrom,
          to: visibleStart,
          deco: Decoration.replace({}),
          isReplace: true,
        },
        {
          from: visibleStart,
          to: visibleEnd,
          deco: Decoration.mark({
            class: linkClass,
            attributes: attrs,
          }),
        },
        {
          from: visibleEnd,
          to: absTo,
          deco: Decoration.replace({}),
          isReplace: true,
        },
      );
    }
  }

  if (lineText.includes("#")) {
    const tagRegex = new RegExp(INLINE_TAG_REGEX.source, "gu");

    for (const match of lineText.matchAll(tagRegex)) {
      const hashInMatch = match[0].indexOf("#");
      const absFrom = lineObj.from + match.index + hashInMatch;
      const absTo = absFrom + 1 + match[1].length;

      if (isInsideCodeNode(ctx.view, absFrom)) continue;

      ctx.items.push({
        from: absFrom,
        to: absTo,
        deco: Decoration.mark({ class: "cm-md-tag" }),
      });
    }
  }
}

function collectDecorations(
  view: EditorView,
  config: LivePreviewConfig,
): DecorationSet {
  const { doc, selection } = view.state;
  const cursorLines = new Set<number>();

  for (const range of selection.ranges) {
    const startLine = doc.lineAt(range.from).number;
    const endLine = doc.lineAt(range.to).number;

    for (let ln = startLine; ln <= endLine; ln += 1) {
      cursorLines.add(ln);
    }
  }

  const ctx: CollectContext = {
    view,
    doc,
    selRanges: selection.ranges,
    cursorLines,
    items: [],
    decoratedCodeLines: new Set<number>(),
    decoratedQuoteLines: new Set<number>(),
    decoratedHeadingLines: new Set<number>(),
  };

  const frontmatterRange = getFrontmatterLineRange(doc);
  const tree = syntaxTree(view.state);

  if (frontmatterRange) {
    for (const visible of view.visibleRanges) {
      const fromLn = Math.max(
        frontmatterRange.startLine,
        doc.lineAt(visible.from).number,
      );
      const toLn = Math.min(
        frontmatterRange.endLine,
        doc.lineAt(visible.to).number,
      );

      for (let ln = fromLn; ln <= toLn; ln += 1) {
        const line = doc.line(ln);
        ctx.items.push({
          from: line.from,
          to: line.from,
          deco: Decoration.line({ class: "cm-md-frontmatter-line" }),
        });
      }
    }
  }

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        if (
          frontmatterRange &&
          doc.lineAt(node.from).number >= frontmatterRange.startLine &&
          doc.lineAt(node.from).number <= frontmatterRange.endLine
        ) {
          return false;
        }

        if (
          !decorateHeadingOrBlockNode(ctx, node) &&
          !decorateInlineNode(ctx, node)
        ) {
          decorateListOrLinkNode(ctx, node);
        }

        return true;
      },
    });
  }

  const notes = config.getNotes();
  const currentFolder = config.getCurrentFolder();
  const scannedLines = new Set<number>();

  for (const { from, to } of view.visibleRanges) {
    const startLn = doc.lineAt(from).number;
    const endLn = doc.lineAt(to).number;

    for (let ln = startLn; ln <= endLn; ln += 1) {
      if (scannedLines.has(ln)) continue;
      scannedLines.add(ln);

      if (
        frontmatterRange &&
        ln >= frontmatterRange.startLine &&
        ln <= frontmatterRange.endLine
      ) {
        continue;
      }

      collectLineWikilinksAndTags(ctx, doc.line(ln), { notes, currentFolder });
    }
  }

  ctx.items.sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    if (a.deco.startSide !== b.deco.startSide) {
      return a.deco.startSide - b.deco.startSide;
    }

    return a.to - b.to;
  });

  const builder = new RangeSetBuilder<Decoration>();
  let lastReplaceTo = -1;

  for (const item of ctx.items) {
    if (item.isReplace) {
      if (item.from < lastReplaceTo) {
        continue;
      }

      lastReplaceTo = Math.max(lastReplaceTo, item.to);
    }

    builder.add(item.from, item.to, item.deco);
  }

  return builder.finish();
}

export function createLivePreviewExtension(
  config: LivePreviewConfig,
): Extension {
  let wasSelectionInsideClickedLink = false;

  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = collectDecorations(view, config);
      }

      update(update: ViewUpdate) {
        const hasRefreshEffect = update.transactions.some((tr) =>
          tr.effects.some((effect) => effect.is(refreshLivePreviewEffect)),
        );

        if (
          update.docChanged ||
          update.selectionSet ||
          update.viewportChanged ||
          hasRefreshEffect
        ) {
          this.decorations = collectDecorations(update.view, config);
        }
      }
    },
    {
      decorations: (instance) => instance.decorations,
    },
  );

  const clickHandler = EditorView.domEventHandlers({
    mousedown(event, view) {
      const targetEl = (
        event.target as HTMLElement | null
      )?.closest<HTMLElement>("[data-wikilink-target]");

      if (!targetEl) {
        wasSelectionInsideClickedLink = false;
        return;
      }

      const linkFrom = Number(targetEl.dataset.wikilinkFrom);
      const linkTo = Number(targetEl.dataset.wikilinkTo);
      const sel = view.state.selection.main;
      wasSelectionInsideClickedLink =
        !Number.isNaN(linkFrom) &&
        !Number.isNaN(linkTo) &&
        sel.from >= linkFrom &&
        sel.to <= linkTo;
    },

    click(event, view) {
      const el = event.target as HTMLElement | null;
      const wikiEl = el?.closest<HTMLElement>("[data-wikilink-target]");

      if (wikiEl) {
        const isModClick = event.metaKey || event.ctrlKey;
        const isDragSelect = !view.state.selection.main.empty;

        if (!isDragSelect && (isModClick || !wasSelectionInsideClickedLink)) {
          const target = wikiEl.dataset.wikilinkTarget ?? "";
          const heading = wikiEl.dataset.wikilinkHeading;

          if (target || heading) {
            event.preventDefault();
            config.onNavigateWikilink(target, heading);
            return true;
          }
        }
      }

      const extEl = el?.closest<HTMLElement>("[data-external-href]");

      if (extEl && (event.metaKey || event.ctrlKey)) {
        const href = extEl.dataset.externalHref;

        if (href && /^https?:\/\//i.test(href)) {
          event.preventDefault();
          window.open(href, "_blank", "noopener,noreferrer");
          return true;
        }
      }

      return false;
    },
  });

  return [plugin, clickHandler];
}
