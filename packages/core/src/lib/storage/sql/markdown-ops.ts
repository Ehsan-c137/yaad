import type { MarkdownNote } from "@yaad/core/types/markdown";

import type { DatabaseDriver } from "./schema";

export async function getMarkdownNotes(
  db: DatabaseDriver,
  workspaceId?: string,
): Promise<MarkdownNote[]> {
  try {
    const rows = workspaceId
      ? await db.select<{ json: string }[]>(
          "SELECT json FROM markdown_notes WHERE workspace_id = $1 ORDER BY updated_at DESC;",
          [workspaceId],
        )
      : await db.select<{ json: string }[]>(
          "SELECT json FROM markdown_notes ORDER BY updated_at DESC;",
        );
    return rows.map((r) => JSON.parse(r.json) as MarkdownNote);
  } catch (error) {
    console.error("[TauriSqlAdapter] Error fetching markdown notes:", error);
    return [];
  }
}

export async function saveMarkdownNote(
  db: DatabaseDriver,
  note: MarkdownNote,
): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO markdown_notes (id, workspace_id, json, updated_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT(id) DO UPDATE SET workspace_id = $2, json = $3, updated_at = $4;`,
      [note.id, note.workspaceId, JSON.stringify(note), note.updatedAt],
    );
  } catch (error) {
    console.error(
      `[TauriSqlAdapter] Error saving markdown note ${note.id}:`,
      error,
    );
  }
}

export async function deleteMarkdownNote(
  db: DatabaseDriver,
  id: string,
): Promise<void> {
  try {
    await db.execute("DELETE FROM markdown_notes WHERE id = $1;", [id]);
  } catch (error) {
    console.error(
      `[TauriSqlAdapter] Error deleting markdown note ${id}:`,
      error,
    );
  }
}
