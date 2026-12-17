import type {
  ChatParticipant,
  ChatParticipantRole,
} from "@yaad/core/types/chat";

import { Avatar, AvatarFallback } from "@ui/avatar";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Loader2, UserMinus } from "lucide-react";

import { cn } from "@/lib/utils";

import { formatEmailName, getInitials } from "../chat-helpers";
import { ROLE_BADGE_CLASS, ROLE_LABEL } from "./helpers";

export interface MemberRowProps {
  participant: ChatParticipant;
  isSelf: boolean;
  canEditRole: boolean;
  canKick: boolean;
  isBusy: boolean;
  isActionDisabled: boolean;
  onRoleChange: (
    participant: ChatParticipant,
    nextRole: ChatParticipantRole,
  ) => void;
  onKick: (participant: ChatParticipant) => void;
}

export function MemberRow({
  participant,
  isSelf,
  canEditRole,
  canKick,
  isBusy,
  isActionDisabled,
  onRoleChange,
  onKick,
}: MemberRowProps) {
  const displayName = formatEmailName(participant.email);

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30">
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar className="size-7 shrink-0 bg-primary/10 text-primary">
          <AvatarFallback className="text-[11px] font-semibold">
            {getInitials(displayName)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-foreground">
              {displayName}
            </span>
            {isSelf ? (
              <span className="text-[10px] text-muted-foreground">(you)</span>
            ) : null}
          </div>
          <p className="truncate text-[11px] text-muted-foreground">
            {participant.email}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {canEditRole ? (
          <select
            value={participant.role}
            onChange={(e) =>
              onRoleChange(participant, e.target.value as ChatParticipantRole)
            }
            disabled={isActionDisabled}
            aria-label={`Role for ${participant.email}`}
            className="h-6 rounded-md border border-border/50 bg-background px-1.5 text-[11px] text-foreground outline-none transition-colors hover:border-border"
          >
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
            <option value="member">Member</option>
          </select>
        ) : (
          <Badge
            variant="outline"
            className={cn(
              "px-2 py-0.5 text-[10px] font-normal",
              ROLE_BADGE_CLASS[participant.role],
            )}
          >
            {ROLE_LABEL[participant.role]}
          </Badge>
        )}

        {canKick ? (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            disabled={isActionDisabled}
            onClick={() => onKick(participant)}
            title={`Kick ${participant.email}`}
            aria-label={`Kick ${participant.email}`}
            className="rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            {isBusy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <UserMinus className="size-3.5" />
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
