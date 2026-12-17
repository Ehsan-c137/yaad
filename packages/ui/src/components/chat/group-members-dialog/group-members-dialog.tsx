import type {
  ChatContact,
  ChatConversation,
  ChatParticipantRole,
} from "@yaad/core/types/chat";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Hash, Loader2, LogOut, UserPlus, Users, X } from "lucide-react";
import { useMemo, useState } from "react";

import { AddMemberPanel } from "./add-member-panel";
import {
  canKickParticipant,
  canManageMembers,
  countOwners,
  getChannelLabel,
  isSoleOwnerWithOthers,
  sortParticipants,
} from "./helpers";
import { MemberRow } from "./member-row";
import { useContactSearch } from "./use-contact-search";
import { useGroupMembersActions } from "./use-group-members-actions";

export interface GroupMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversation: ChatConversation;
  currentUserId: string | null;
  isMockConversation?: boolean;
}

export function GroupMembersDialog({
  open,
  onOpenChange,
  conversation,
  currentUserId,
  isMockConversation = false,
}: GroupMembersDialogProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newMemberRole, setNewMemberRole] =
    useState<ChatParticipantRole>("member");

  const currentParticipant = conversation.participants.find(
    (p) => p.userId === currentUserId,
  );
  const currentRole: ChatParticipantRole = currentParticipant?.role ?? "member";
  const isOwner = currentRole === "owner";
  const canAddMembers = canManageMembers(currentRole);

  const ownerCount = useMemo(
    () => countOwners(conversation.participants),
    [conversation.participants],
  );

  const sortedParticipants = useMemo(
    () => sortParticipants(conversation.participants),
    [conversation.participants],
  );

  const participantIds = useMemo(
    () => new Set(conversation.participants.map((p) => p.userId)),
    [conversation.participants],
  );

  const soleOwnerWithOthers = isSoleOwnerWithOthers(
    currentRole,
    conversation.participants,
  );

  const { query, contacts, isSearching, setQuery, resetSearch } =
    useContactSearch({
      enabled: open && canAddMembers && isAddOpen,
      isMockConversation,
      participantIds,
    });

  const {
    busyUserId,
    isLeaving,
    addMember,
    kickMember,
    changeMemberRole,
    leaveGroup,
  } = useGroupMembersActions({
    conversationId: conversation.id,
    currentUserId,
    isOwner,
    isMockConversation,
    isSoleOwnerWithOthers: soleOwnerWithOthers,
  });

  const resetAddPanel = () => {
    setIsAddOpen(false);
    setNewMemberRole("member");
    resetSearch();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetAddPanel();
    }

    onOpenChange(nextOpen);
  };

  const handleToggleAddPanel = () => {
    if (isAddOpen) {
      resetAddPanel();
    } else {
      setIsAddOpen(true);
    }
  };

  const handleAddMember = async (contact: ChatContact) => {
    const added = await addMember(contact, newMemberRole);

    if (added) {
      resetAddPanel();
    }
  };

  const memberCount = conversation.participants.length;
  const isActionDisabled = busyUserId !== null || isLeaving;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col gap-4 overflow-hidden rounded-4xl p-5">
        <DialogHeader className="shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              {conversation.type === "workspace" ? (
                <Hash className="size-4" />
              ) : (
                <Users className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle className="truncate text-base font-semibold">
                  {conversation.title?.trim() ?? "Untitled Group"}
                </DialogTitle>
                <Badge variant="secondary" className="shrink-0 text-[10px]">
                  {getChannelLabel(conversation.type)}
                </Badge>
              </div>
              <DialogDescription className="text-xs">
                {memberCount} {memberCount === 1 ? "member" : "members"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="text-xs font-semibold text-muted-foreground">
              Members ({sortedParticipants.length})
            </h3>

            {canAddMembers ? (
              <Button
                type="button"
                size="sm"
                variant={isAddOpen ? "ghost" : "secondary"}
                onClick={handleToggleAddPanel}
                className="h-7 rounded-full px-2.5 text-xs"
              >
                {isAddOpen ? (
                  <>
                    <X className="mr-1 size-3.5" />
                    Cancel
                  </>
                ) : (
                  <>
                    <UserPlus className="mr-1 size-3.5" />
                    Add member
                  </>
                )}
              </Button>
            ) : null}
          </div>

          {canAddMembers && isAddOpen ? (
            <AddMemberPanel
              isOwner={isOwner}
              newMemberRole={newMemberRole}
              onNewMemberRoleChange={setNewMemberRole}
              query={query}
              onQueryChange={setQuery}
              contacts={contacts}
              isSearching={isSearching}
              busyUserId={busyUserId}
              isDisabled={isLeaving}
              onAddMember={(contact) => void handleAddMember(contact)}
            />
          ) : null}

          <div className="divide-y divide-border/30 overflow-hidden rounded-2xl border border-border/50 bg-background/60">
            {sortedParticipants.map((participant) => {
              const isLastOwner =
                participant.role === "owner" && ownerCount <= 1;

              return (
                <MemberRow
                  key={participant.userId}
                  participant={participant}
                  isSelf={participant.userId === currentUserId}
                  canEditRole={isOwner && !isLastOwner}
                  canKick={canKickParticipant(
                    currentRole,
                    currentUserId,
                    participant,
                  )}
                  isBusy={busyUserId === participant.userId}
                  isActionDisabled={isActionDisabled}
                  onRoleChange={(target, nextRole) =>
                    void changeMemberRole(target, nextRole)
                  }
                  onKick={(target) => void kickMember(target)}
                />
              );
            })}
          </div>
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between gap-2 sm:justify-between">
          {currentParticipant ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={soleOwnerWithOthers || isActionDisabled}
                onClick={() => void leaveGroup(() => handleOpenChange(false))}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                {isLeaving ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                ) : (
                  <LogOut className="mr-1.5 size-3.5" />
                )}
                Leave
              </Button>
              {soleOwnerWithOthers ? (
                <span className="text-[11px] text-muted-foreground">
                  Promote another owner before leaving
                </span>
              ) : null}
            </div>
          ) : (
            <span />
          )}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleOpenChange(false)}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
