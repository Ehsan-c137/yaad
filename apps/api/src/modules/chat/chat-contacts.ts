import type { ChatContact } from '@yaad/core/types/chat.ts';

import { NotFoundException } from '@nestjs/common';
import { and, eq, ilike, inArray, ne } from 'drizzle-orm';

import type { Database } from '../../database/database.module.ts';

import { users, workspaceMembers, workspaces } from '../../database/schema.js';
import {
  MAX_EMAIL_SEARCH_RESULTS,
  MIN_EMAIL_QUERY_LENGTH,
  toDisplayName,
} from './chat-utils.js';

export async function getWorkspaceUserIds(
  db: Database,
  workspaceId: string,
): Promise<Set<string>> {
  const wsRows = await db
    .select({ ownerId: workspaces.ownerId, isDeleted: workspaces.isDeleted })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  const ws = wsRows.at(0);

  if (!ws || ws.isDeleted) {
    throw new NotFoundException(`Workspace ${workspaceId} not found`);
  }

  const members = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  const ids = new Set<string>([ws.ownerId]);

  for (const m of members) {
    ids.add(m.userId);
  }

  return ids;
}

/**
 * Lists workspace collaborators for userId and optionally searches signed-up
 * users by email when query length >= MIN_EMAIL_QUERY_LENGTH.
 */
export async function queryChatContacts(
  db: Database,
  userId: string,
  query?: string,
): Promise<ChatContact[]> {
  const [ownedRows, memberRows] = await Promise.all([
    db
      .select({ id: workspaces.id, name: workspaces.name })
      .from(workspaces)
      .where(
        and(eq(workspaces.ownerId, userId), eq(workspaces.isDeleted, false)),
      ),
    db
      .select({ id: workspaces.id, name: workspaces.name })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          eq(workspaceMembers.userId, userId),
          eq(workspaces.isDeleted, false),
        ),
      ),
  ]);

  const workspaceNameById = new Map<string, string>();

  for (const row of [...ownedRows, ...memberRows]) {
    workspaceNameById.set(row.id, row.name);
  }

  const contactsMap = new Map<string, ChatContact>();
  const workspaceIds = Array.from(workspaceNameById.keys());

  if (workspaceIds.length > 0) {
    const [collabMembers, collabOwners] = await Promise.all([
      db
        .select({
          userId: users.id,
          email: users.email,
          workspaceId: workspaceMembers.workspaceId,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(
          and(
            inArray(workspaceMembers.workspaceId, workspaceIds),
            ne(users.id, userId),
          ),
        ),
      db
        .select({
          userId: users.id,
          email: users.email,
          workspaceId: workspaces.id,
        })
        .from(workspaces)
        .innerJoin(users, eq(users.id, workspaces.ownerId))
        .where(and(inArray(workspaces.id, workspaceIds), ne(users.id, userId))),
    ]);

    for (const row of [...collabMembers, ...collabOwners]) {
      const wsName = workspaceNameById.get(row.workspaceId);
      const existing = contactsMap.get(row.userId);

      if (existing) {
        if (wsName && !existing.workspaceNames.includes(wsName)) {
          existing.workspaceNames.push(wsName);
        }
      } else {
        contactsMap.set(row.userId, {
          userId: row.userId,
          email: row.email,
          displayName: toDisplayName(row.email),
          isCollaborator: true,
          workspaceNames: wsName ? [wsName] : [],
        });
      }
    }
  }

  const trimmed = query?.trim().toLowerCase() ?? '';
  let result = Array.from(contactsMap.values());

  if (trimmed) {
    result = result.filter(
      (c) =>
        c.email.toLowerCase().includes(trimmed) ||
        c.displayName.toLowerCase().includes(trimmed),
    );

    if (trimmed.length >= MIN_EMAIL_QUERY_LENGTH) {
      const matchedUsers = await db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(and(ilike(users.email, `%${trimmed}%`), ne(users.id, userId)))
        .limit(MAX_EMAIL_SEARCH_RESULTS);

      for (const u of matchedUsers) {
        if (!contactsMap.has(u.id)) {
          result.push({
            userId: u.id,
            email: u.email,
            displayName: toDisplayName(u.email),
            isCollaborator: false,
            workspaceNames: [],
          });
        }
      }
    }
  }

  return result.sort((a, b) => {
    if (a.isCollaborator !== b.isCollaborator) {
      return a.isCollaborator ? -1 : 1;
    }

    return a.email.localeCompare(b.email);
  });
}
