import type {
  BacklinkEntry,
  BacklinkMatch,
  MarkdownFolderNode,
  MarkdownHeading,
  MarkdownNote,
  OutgoingLinkEntry,
  ParsedWikilink,
} from "@yaad/core/types/markdown";

interface TextRange {
  from: number;
  to: number;
}

const WIKILINK_REGEX = /\[\[([^\n\]]+)\]\](?!\])/g;
const WIKILINK_INNER_REGEX = /\[\[([^\n\]|]+)(?:\|([^\n\]]+))?\]\]/g;
const INLINE_TAG_REGEX = /(?:^|[\s(])#(\p{L}[\w\p{L}\p{N}\-/]*)/gu;
const FENCE_OPEN_REGEX = /^[\t ]{0,3}(`{3,}|~{3,})/;
const FENCE_CLOSE_REGEX = /^(`{3,}|~{3,})[\t ]*$/;

/**
 * Normalizes a folder path into slash-separated segments with no leading,
 * trailing, empty, or parent-traversal segments.
 */
export function normalizeFolderPath(raw: string): string {
  return raw
    .replaceAll("\\", "/")
    .split("/")
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .join("/");
}

/**
 * Returns the canonical workspace-relative display path for a Markdown note
 * without a `.md` extension (e.g. `"prompts/system-prompt"` or `"Welcome"`).
 */
export function getNoteDisplayPath(
  note: Pick<MarkdownNote, "folder" | "title">,
): string {
  const folder = normalizeFolderPath(note.folder);
  const title = note.title.trim() || "Untitled";
  return folder ? `${folder}/${title}` : title;
}

/**
 * Sanitizes a note title into a safe `.md` download filename.
 */
export function sanitizeMarkdownFilename(title: string): string {
  const cleaned = title
    .trim()
    .replace(/["%*/:<>?\\|]/g, "-")
    .replace(/\s+/g, " ");
  const base = cleaned || "Untitled";
  return base.toLowerCase().endsWith(".md") ? base : `${base}.md`;
}

function findMatchingBackticks(ctx: {
  markdown: string;
  start: number;
  tickLen: number;
  fenceRanges: readonly TextRange[];
}): number {
  const { markdown, start, tickLen, fenceRanges } = ctx;
  let cursor = start;

  while (cursor < markdown.length) {
    const pos = cursor;
    const insideFence = fenceRanges.some((r) => pos >= r.from && pos < r.to);

    if (insideFence) {
      return -1;
    }

    if (markdown[cursor] === "`") {
      let run = 1;

      while (markdown[cursor + run] === "`") {
        run += 1;
      }

      if (run === tickLen) {
        return cursor;
      }

      cursor += run;
      continue;
    }

    cursor += 1;
  }

  return -1;
}

/**
 * Computes byte/character offsets for fenced code blocks and inline code spans
 * so wikilink, tag, and heading parsers ignore literal code examples.
 */
function computeCodeRanges(markdown: string): TextRange[] {
  const ranges: TextRange[] = [];
  const lines = markdown.split("\n");
  let offset = 0;
  let activeFenceChar: "`" | "~" | null = null;
  let activeFenceLen = 0;
  let fenceStart = 0;

  for (const line of lines) {
    const lineStart = offset;
    const lineEnd = offset + line.length;

    if (activeFenceChar) {
      const trimmed = line.trim();
      const closeMatch = FENCE_CLOSE_REGEX.exec(trimmed);

      if (
        closeMatch?.[1].startsWith(activeFenceChar) &&
        closeMatch[1].length >= activeFenceLen
      ) {
        ranges.push({ from: fenceStart, to: lineEnd });
        activeFenceChar = null;
        activeFenceLen = 0;
      }
    } else {
      const openMatch = FENCE_OPEN_REGEX.exec(line);

      if (openMatch) {
        const marker = openMatch[1];
        const char = marker[0] as "`" | "~";
        const rest = line.slice(openMatch[0].length);

        // CommonMark disallows backticks in the info string of backtick fences
        if (char !== "`" || !rest.includes("`")) {
          activeFenceChar = char;
          activeFenceLen = marker.length;
          fenceStart = lineStart;
        }
      }
    }

    offset = lineEnd + 1;
  }

  if (activeFenceChar) {
    ranges.push({ from: fenceStart, to: markdown.length });
  }

  // Scan inline code spans outside fenced ranges
  const fenceRanges = [...ranges];
  let idx = 0;
  let fenceIdx = 0;

  while (idx < markdown.length) {
    while (fenceIdx < fenceRanges.length && fenceRanges[fenceIdx].to <= idx) {
      fenceIdx += 1;
    }

    if (
      fenceIdx < fenceRanges.length &&
      idx >= fenceRanges[fenceIdx].from &&
      idx < fenceRanges[fenceIdx].to
    ) {
      idx = fenceRanges[fenceIdx].to;
      continue;
    }

    if (markdown[idx] === "`") {
      let tickLen = 1;

      while (markdown[idx + tickLen] === "`") {
        tickLen += 1;
      }

      const closeStart = findMatchingBackticks({
        markdown,
        start: idx + tickLen,
        tickLen,
        fenceRanges,
      });

      if (closeStart !== -1) {
        ranges.push({ from: idx, to: closeStart + tickLen });
        idx = closeStart + tickLen;
        continue;
      }

      idx += tickLen;
      continue;
    }

    idx += 1;
  }

  return ranges.sort((a, b) => a.from - b.from);
}

function isRangeInsideCode(
  from: number,
  to: number,
  codeRanges: readonly TextRange[],
): boolean {
  let lo = 0;
  let hi = codeRanges.length - 1;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const range = codeRanges[mid];

    if (to <= range.from) {
      hi = mid - 1;
    } else if (from >= range.to) {
      lo = mid + 1;
    } else {
      return true;
    }
  }

  return false;
}

function parseAtxHeading(line: string): { level: number; text: string } | null {
  let idx = 0;

  while (idx < 3 && (line[idx] === " " || line[idx] === "\t")) {
    idx += 1;
  }

  let level = 0;

  while (level < 7 && line[idx + level] === "#") {
    level += 1;
  }

  if (level === 0 || level > 6) return null;

  const afterHashes = line[idx + level];

  if (afterHashes !== " " && afterHashes !== "\t") {
    return null;
  }

  let content = line.slice(idx + level + 1).trim();

  // Strip optional CommonMark closing sequence of `#`s preceded by whitespace
  if (content.endsWith("#")) {
    const withoutTrailingHashes = content.replace(/#+$/, "");

    if (
      withoutTrailingHashes.length === 0 ||
      withoutTrailingHashes.endsWith(" ") ||
      withoutTrailingHashes.endsWith("\t")
    ) {
      content = withoutTrailingHashes.trim();
    }
  }

  if (!content) return null;
  return { level, text: content };
}

/**
 * Parses `[[target]]`, `[[target|alias]]`, `[[target#heading]]`, and
 * `[[target#heading|alias]]` wikilinks outside code blocks and inline code.
 */
export function parseWikilinks(markdown: string): ParsedWikilink[] {
  if (!markdown.includes("[[")) return [];

  const codeRanges = computeCodeRanges(markdown);
  const results: ParsedWikilink[] = [];
  const regex = new RegExp(WIKILINK_INNER_REGEX.source, "g");

  for (const match of markdown.matchAll(regex)) {
    const from = match.index;
    const raw = match[0];
    const to = from + raw.length;

    if (isRangeInsideCode(from, to, codeRanges)) {
      continue;
    }

    const body = match[1];
    const aliasRaw = match[2] as string | undefined;
    const hashIdx = body.indexOf("#");

    const target = (hashIdx === -1 ? body : body.slice(0, hashIdx)).trim();
    const heading =
      hashIdx === -1 ? undefined : body.slice(hashIdx + 1).trim() || undefined;
    const alias = aliasRaw?.trim() ?? undefined;

    if (!target && !heading) {
      continue;
    }

    results.push({
      raw,
      target,
      ...(heading ? { heading } : {}),
      ...(alias ? { alias } : {}),
      from,
      to,
    });
  }

  return results;
}

/**
 * Extracts unique inline `#tags` outside code spans and ATX headings.
 */
export function extractInlineTags(markdown: string): string[] {
  if (!markdown.includes("#")) return [];

  const codeRanges = computeCodeRanges(markdown);
  const seen = new Set<string>();
  const tags: string[] = [];
  const regex = new RegExp(INLINE_TAG_REGEX.source, "gu");

  for (const match of markdown.matchAll(regex)) {
    const full = match[0];
    const tag = match[1];
    const hashOffset = match.index + full.indexOf("#");
    const tagEnd = hashOffset + 1 + tag.length;

    if (isRangeInsideCode(hashOffset, tagEnd, codeRanges)) {
      continue;
    }

    const normalized = tag.toLowerCase();

    if (!seen.has(normalized)) {
      seen.add(normalized);
      tags.push(tag);
    }
  }

  return tags;
}

/**
 * Extracts ATX Markdown headings (`#` through `######`) outside fenced code blocks.
 */
export function extractHeadings(markdown: string): MarkdownHeading[] {
  const codeRanges = computeCodeRanges(markdown);
  const lines = markdown.split("\n");
  const headings: MarkdownHeading[] = [];
  let offset = 0;

  for (const [i, line] of lines.entries()) {
    const lineStart = offset;
    const lineEnd = offset + line.length;

    if (!isRangeInsideCode(lineStart, lineEnd, codeRanges)) {
      const parsed = parseAtxHeading(line);

      if (parsed) {
        headings.push({
          level: parsed.level,
          text: parsed.text,
          line: i + 1,
        });
      }
    }

    offset = lineEnd + 1;
  }

  return headings;
}

/**
 * Resolves a wikilink target string to a non-deleted Markdown note in the workspace.
 * Prefers explicit `folder/title` matches, then sibling-folder matches, then global title matches.
 */
export function resolveWikilinkTarget(
  rawTarget: string,
  notes: readonly MarkdownNote[],
  currentFolder = "",
): MarkdownNote | undefined {
  const normalizedTarget = rawTarget
    .replaceAll("\\", "/")
    .replace(/\.md$/i, "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();

  if (!normalizedTarget) return undefined;

  const activeNotes = notes.filter((n) => !n.isDeleted);

  // 1. Explicit folder/title path match
  if (normalizedTarget.includes("/")) {
    return activeNotes.find(
      (note) => getNoteDisplayPath(note).toLowerCase() === normalizedTarget,
    );
  }

  // 2. Sibling note in the current folder
  const normCurrentFolder = normalizeFolderPath(currentFolder).toLowerCase();
  const siblingMatch = activeNotes.find(
    (note) =>
      normalizeFolderPath(note.folder).toLowerCase() === normCurrentFolder &&
      note.title.trim().toLowerCase() === normalizedTarget,
  );

  if (siblingMatch) return siblingMatch;

  // 3. Title match anywhere, preferring root/shallowest path then newer edit
  const titleMatches = activeNotes
    .filter((note) => note.title.trim().toLowerCase() === normalizedTarget)
    .sort((a, b) => {
      const depthDiff =
        normalizeFolderPath(a.folder).length -
        normalizeFolderPath(b.folder).length;
      if (depthDiff !== 0) return depthDiff;
      return b.updatedAt - a.updatedAt;
    });

  return titleMatches[0];
}

function getLineInfoAtOffset(
  text: string,
  offset: number,
): { lineNumber: number; snippet: string } {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const lineStart = text.lastIndexOf("\n", safeOffset - 1) + 1;
  const nextNewline = text.indexOf("\n", safeOffset);
  const lineEnd = nextNewline === -1 ? text.length : nextNewline;

  let lineNumber = 1;

  for (let i = 0; i < lineStart; i += 1) {
    if (text[i] === "\n") lineNumber += 1;
  }

  const rawLine = text.slice(lineStart, lineEnd).trim();
  const snippet =
    rawLine.length > 140 ? `${rawLine.slice(0, 137)}...` : rawLine;

  return { lineNumber, snippet };
}

/**
 * Computes outgoing wikilink targets for a given note.
 */
export function buildOutgoingLinks(
  sourceNote: MarkdownNote,
  allNotes: readonly MarkdownNote[],
): OutgoingLinkEntry[] {
  const links = parseWikilinks(sourceNote.content);

  return links.map((link) => ({
    link,
    resolvedNote: link.target
      ? resolveWikilinkTarget(link.target, allNotes, sourceNote.folder)
      : sourceNote,
  }));
}

/**
 * Indexes all incoming backlinks across active notes, keyed by target `note.id`.
 */
export function buildBacklinksIndex(
  notes: readonly MarkdownNote[],
): Map<string, BacklinkEntry[]> {
  const index = new Map<string, BacklinkEntry[]>();
  const activeNotes = notes.filter((n) => !n.isDeleted);

  for (const sourceNote of activeNotes) {
    const links = parseWikilinks(sourceNote.content);
    const matchesByTarget = new Map<string, BacklinkMatch[]>();

    for (const link of links) {
      if (!link.target) continue;

      const resolved = resolveWikilinkTarget(
        link.target,
        activeNotes,
        sourceNote.folder,
      );

      if (!resolved || resolved.id === sourceNote.id) {
        continue;
      }

      const { lineNumber, snippet } = getLineInfoAtOffset(
        sourceNote.content,
        link.from,
      );
      const list = matchesByTarget.get(resolved.id) ?? [];
      list.push({ lineNumber, snippet, from: link.from, to: link.to });
      matchesByTarget.set(resolved.id, list);
    }

    for (const [targetId, matches] of matchesByTarget.entries()) {
      const existing = index.get(targetId) ?? [];
      existing.push({ sourceNote, matches });
      index.set(targetId, existing);
    }
  }

  return index;
}

/**
 * Rewrites wikilinks inside `markdown` when a note is renamed, preserving
 * `#heading`, `|alias`, folder prefixes, and ignoring code blocks/spans.
 */
export function rewriteWikilinksOnRename(
  markdown: string,
  target: { oldTitle: string; oldFolder: string },
  newTitle: string,
): string {
  const links = parseWikilinks(markdown);
  if (links.length === 0) return markdown;

  const trimmedOldTitle = target.oldTitle.trim().toLowerCase();
  const trimmedNewTitle = newTitle.trim();
  if (!trimmedOldTitle || !trimmedNewTitle) return markdown;

  const oldFullPath = getNoteDisplayPath({
    folder: target.oldFolder,
    title: target.oldTitle,
  }).toLowerCase();
  const normFolder = normalizeFolderPath(target.oldFolder);

  let result = "";
  let cursor = 0;

  for (const link of links) {
    const targetNorm = link.target
      .replaceAll("\\", "/")
      .replace(/\.md$/i, "")
      .trim()
      .replace(/^\/+|\/+$/g, "")
      .toLowerCase();

    const matchesTitle = targetNorm === trimmedOldTitle;
    const matchesPath = targetNorm === oldFullPath;

    if (!matchesTitle && !matchesPath) {
      continue;
    }

    const nextTarget =
      matchesPath && normFolder
        ? `${normFolder}/${trimmedNewTitle}`
        : trimmedNewTitle;
    const headingPart = link.heading ? `#${link.heading}` : "";
    const aliasPart = link.alias ? `|${link.alias}` : "";
    const replacement = `[[${nextTarget}${headingPart}${aliasPart}]]`;

    result += markdown.slice(cursor, link.from) + replacement;
    cursor = link.to;
  }

  if (cursor === 0) return markdown;
  return result + markdown.slice(cursor);
}

/**
 * Builds a deterministic sorted folder+note hierarchy from active workspace notes
 * and any explicit (possibly empty) folders.
 */
export function buildFolderTree(
  notes: readonly MarkdownNote[],
  explicitFolders: readonly string[] = [],
): MarkdownFolderNode {
  const root: MarkdownFolderNode = {
    name: "",
    path: "",
    folders: [],
    notes: [],
  };

  const folderMap = new Map<string, MarkdownFolderNode>([["", root]]);

  const ensureFolder = (rawPath: string): MarkdownFolderNode => {
    const clean = normalizeFolderPath(rawPath);
    if (!clean) return root;

    const existing = folderMap.get(clean);
    if (existing) return existing;

    const segments = clean.split("/");
    let currentPath = "";
    let parent = root;

    for (const seg of segments) {
      currentPath = currentPath ? `${currentPath}/${seg}` : seg;
      let node = folderMap.get(currentPath);

      if (!node) {
        node = {
          name: seg,
          path: currentPath,
          folders: [],
          notes: [],
        };
        folderMap.set(currentPath, node);
        parent.folders.push(node);
      }

      parent = node;
    }

    return parent;
  };

  for (const folder of explicitFolders) {
    ensureFolder(folder);
  }

  for (const note of notes) {
    if (note.isDeleted) continue;
    const folderNode = ensureFolder(note.folder);
    folderNode.notes.push(note);
  }

  const sortNode = (node: MarkdownFolderNode): void => {
    node.folders.sort((a, b) => a.name.localeCompare(b.name));
    node.notes.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }

      return (a.title || "Untitled").localeCompare(b.title || "Untitled");
    });

    for (const child of node.folders) {
      sortNode(child);
    }
  };

  sortNode(root);
  return root;
}

export { WIKILINK_REGEX };
