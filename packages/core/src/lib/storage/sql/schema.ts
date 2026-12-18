// ---------------------------------------------------------------------------
// Driver interface
// ---------------------------------------------------------------------------

export interface DatabaseDriver {
  execute: (
    query: string,
    bindValues?: unknown[],
  ) => Promise<{ rowsAffected: number }>;
  select: <T = unknown>(query: string, bindValues?: unknown[]) => Promise<T>;
}

// ---------------------------------------------------------------------------
// Schema DDL
// ---------------------------------------------------------------------------

export const DDL_WORKSPACES = `
  CREATE TABLE IF NOT EXISTS workspaces (
    id         TEXT PRIMARY KEY,
    json       TEXT    NOT NULL,
    updated_at INTEGER
  );
`;

export const DDL_WORKSPACE_TREES = `
  CREATE TABLE IF NOT EXISTS workspace_trees (
    workspace_id TEXT PRIMARY KEY,
    json         TEXT    NOT NULL,
    updated_at   INTEGER
  );
`;

export const DDL_DOCUMENTS = `
  CREATE TABLE IF NOT EXISTS documents (
    id         TEXT PRIMARY KEY,
    json       TEXT    NOT NULL,
    updated_at INTEGER
  );
`;

export const DDL_BLOBS = `
  CREATE TABLE IF NOT EXISTS blobs (
    id         TEXT PRIMARY KEY,
    data       TEXT    NOT NULL,
    type       TEXT,
    updated_at INTEGER
  );
`;

export const DDL_BLOCK_TAGS = `
  CREATE TABLE IF NOT EXISTS block_tags (
    tag_id     TEXT    NOT NULL,
    page_id    TEXT    NOT NULL,
    block_id   TEXT    NOT NULL,
    block_type TEXT    NOT NULL,
    snippet    TEXT,
    updated_at INTEGER,
    PRIMARY KEY (tag_id, page_id, block_id)
  );
`;

export const DDL_TAGS = `
  CREATE TABLE IF NOT EXISTS tags (
    id         TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    color      TEXT    NOT NULL,
    created_at INTEGER,
    updated_at INTEGER,
    json       TEXT    NOT NULL
  );
`;

export const DDL_CALENDAR_EVENTS = `
  CREATE TABLE IF NOT EXISTS calendar_events (
    id         TEXT PRIMARY KEY,
    json       TEXT    NOT NULL,
    updated_at INTEGER
  );
`;

export const DDL_CALENDAR_CATEGORIES = `
  CREATE TABLE IF NOT EXISTS calendar_categories (
    id         TEXT PRIMARY KEY,
    json       TEXT    NOT NULL,
    updated_at INTEGER
  );
`;

export const DDL_MARKDOWN_NOTES = `
  CREATE TABLE IF NOT EXISTS markdown_notes (
    id           TEXT PRIMARY KEY,
    workspace_id TEXT    NOT NULL,
    json         TEXT    NOT NULL,
    updated_at   INTEGER
  );
`;

export const DDL_IDX_BLOCK_TAGS_TAG_ID = `
  CREATE INDEX IF NOT EXISTS idx_block_tags_tag_id ON block_tags(tag_id);
`;

export const DDL_IDX_MARKDOWN_NOTES_WS_ID = `
  CREATE INDEX IF NOT EXISTS idx_markdown_notes_workspace_id ON markdown_notes(workspace_id);
`;

export const ALL_DDL = [
  DDL_WORKSPACES,
  DDL_WORKSPACE_TREES,
  DDL_DOCUMENTS,
  DDL_BLOBS,
  DDL_BLOCK_TAGS,
  DDL_TAGS,
  DDL_CALENDAR_EVENTS,
  DDL_CALENDAR_CATEGORIES,
  DDL_MARKDOWN_NOTES,
  DDL_IDX_BLOCK_TAGS_TAG_ID,
  DDL_IDX_MARKDOWN_NOTES_WS_ID,
] as const;
