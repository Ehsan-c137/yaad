import { Loader2, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { MemberListProps } from "./types";

import { MemberRow } from "./member-row";

export function MemberList({
  members,
  isLoading,
  currentUserEmail,
  canManageRoles,
  onRemove,
  onUpdateRole,
}: MemberListProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground px-0.5">
        <span className="flex items-center gap-1.5">
          <Users className="size-3.5" />
          {t("workspaceCollaborators", { count: members.length })}
        </span>
        {isLoading && (
          <span className="inline-flex animate-spin">
            <Loader2 className="size-3 text-muted-foreground" />
          </span>
        )}
      </div>

      <div className="max-h-52 overflow-y-auto rounded-lg border border-border/40 bg-background/50 divide-y divide-border/30">
        {members.length === 0 && !isLoading ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            {t("noCollaboratorsYet")}
          </div>
        ) : (
          members.map((member) => (
            <MemberRow
              key={member.id || member.userId}
              member={member}
              currentUserEmail={currentUserEmail}
              canManageRoles={canManageRoles}
              onRemove={onRemove}
              onUpdateRole={onUpdateRole}
            />
          ))
        )}
      </div>
    </div>
  );
}
