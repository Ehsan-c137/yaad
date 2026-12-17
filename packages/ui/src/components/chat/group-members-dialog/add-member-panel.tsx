import type { ChatContact, ChatParticipantRole } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Loader2, Search, UserPlus } from "lucide-react";

export interface AddMemberPanelProps {
  isOwner: boolean;
  newMemberRole: ChatParticipantRole;
  onNewMemberRoleChange: (role: ChatParticipantRole) => void;
  query: string;
  onQueryChange: (query: string) => void;
  contacts: ChatContact[];
  isSearching: boolean;
  busyUserId: string | null;
  isDisabled: boolean;
  onAddMember: (contact: ChatContact) => void;
}

export function AddMemberPanel({
  isOwner,
  newMemberRole,
  onNewMemberRoleChange,
  query,
  onQueryChange,
  contacts,
  isSearching,
  busyUserId,
  isDisabled,
  onAddMember,
}: AddMemberPanelProps) {
  const trimmedQuery = query.trim();

  return (
    <div className="space-y-2 rounded-2xl border border-border/50 bg-muted/20 p-2.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search collaborators or enter email (3+ chars)..."
            aria-label="Search users to add"
            autoFocus
            className="h-8 pl-8 text-xs"
          />
        </div>

        {isOwner ? (
          <select
            value={newMemberRole}
            onChange={(e) =>
              onNewMemberRoleChange(e.target.value as ChatParticipantRole)
            }
            aria-label="Role for new member"
            className="h-8 shrink-0 rounded-md border border-border/50 bg-background px-2 text-xs text-foreground outline-none"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        ) : null}
      </div>

      {trimmedQuery ? (
        <div className="max-h-36 space-y-1 overflow-y-auto">
          {isSearching ? (
            <div className="flex items-center justify-center py-3 text-xs text-muted-foreground">
              <Loader2 className="mr-2 size-3.5 animate-spin" />
              Searching users...
            </div>
          ) : contacts.length === 0 ? (
            <p className="py-2.5 text-center text-xs text-muted-foreground">
              {trimmedQuery.length < 3
                ? "No matching collaborators. Type 3+ chars to search all users."
                : "No matching users available to add."}
            </p>
          ) : (
            contacts.map((contact) => {
              const isAdding = busyUserId === contact.userId;

              return (
                <div
                  key={contact.userId}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">
                      {contact.displayName}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {contact.email}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyUserId !== null || isDisabled}
                    onClick={() => onAddMember(contact)}
                    aria-label={`Add ${contact.email}`}
                    className="h-7 shrink-0 rounded-full px-2.5 text-xs"
                  >
                    {isAdding ? (
                      <Loader2 className="mr-1 size-3 animate-spin" />
                    ) : (
                      <UserPlus className="mr-1 size-3" />
                    )}
                    Add
                  </Button>
                </div>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
