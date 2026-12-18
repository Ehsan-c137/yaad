export type MarkdownEditorMode = "live" | "source";

export interface MarkdownNote {
  id: string;
  workspaceId: string;
  title: string;
  folder: string;
  content: string;
  isPinned?: boolean;
  isDeleted?: boolean;
  deletedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type MarkdownNoteMap = Partial<Record<string, MarkdownNote>>;

export interface ParsedWikilink {
  raw: string;
  target: string;
  heading?: string;
  alias?: string;
  from: number;
  to: number;
}

export interface OutgoingLinkEntry {
  link: ParsedWikilink;
  resolvedNote?: MarkdownNote;
}

export interface BacklinkMatch {
  lineNumber: number;
  snippet: string;
  from: number;
  to: number;
}

export interface BacklinkEntry {
  sourceNote: MarkdownNote;
  matches: BacklinkMatch[];
}

export interface MarkdownHeading {
  level: number;
  text: string;
  line: number;
}

export interface MarkdownFolderNode {
  name: string;
  path: string;
  folders: MarkdownFolderNode[];
  notes: MarkdownNote[];
}
