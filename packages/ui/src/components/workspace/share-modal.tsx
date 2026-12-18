import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { workspaceMemberService as defaultMemberService } from "@yaad/core/services/workspace-member-service";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ShareModalProps } from "./types";

import { GuestNotice } from "./guest-notice";
import { InviteMemberForm } from "./invite-member-form";
import { MemberList } from "./member-list";
import { ShareLinkBar } from "./share-link-bar";
import { useWorkspaceMembers } from "./use-workspace-members";

const AuthModal = lazy(() =>
  import("@/components/auth/auth-modal").then((m) => ({
    default: m.AuthModal,
  })),
);

export function ShareModal({
  open,
  onOpenChange,
  workspaceId,
  workspaceName = "Workspace",
  workspaceIcon = "📁",
  pageId,
  memberService = defaultMemberService,
}: ShareModalProps) {
  const { t } = useTranslation();
  const token = useUserStore((s) => s.token);
  const currentUserId = useUserStore((s) => s.userId);
  const currentUserEmail = useUserStore((s) => s.email);
  const isAuthenticated = Boolean(token);

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  const { members, isLoading, addMember, removeMember, updateMemberRole } =
    useWorkspaceMembers({
      workspaceId,
      memberService,
      isAuthenticated,
      isOpen: open,
    });

  const currentMember = members.find(
    (m) =>
      (currentUserId && m.userId === currentUserId) ||
      (currentUserEmail && m.email === currentUserEmail),
  );
  const canManageRoles = isAuthenticated && currentMember?.role === "owner";

  useEffect(() => {
    if (
      !open ||
      !isAuthenticated ||
      !canManageRoles ||
      !memberService.createInvite
    ) {
      setInviteToken(null);
      return;
    }

    let isMounted = true;

    memberService
      .createInvite(workspaceId, "member")
      .then((res) => {
        if (isMounted) {
          setInviteToken(res.inviteToken);
        }
      })
      .catch(() => {
        if (isMounted) {
          setInviteToken(null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [open, isAuthenticated, canManageRoles, workspaceId, memberService]);

  const baseShareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/workspace/${workspaceId}${pageId ? `/${pageId}` : ""}`
      : "";
  const shareUrl =
    baseShareUrl && inviteToken
      ? `${baseShareUrl}?invite=${encodeURIComponent(inviteToken)}`
      : baseShareUrl;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col gap-4 overflow-hidden rounded-4xl p-4">
          <DialogHeader className="flex flex-col gap-1 shrink-0">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-base">
                {workspaceIcon}
              </span>
              <DialogTitle className="text-lg font-semibold tracking-tight">
                {t("shareWorkspaceTitle", { name: workspaceName })}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("shareWorkspaceDesc")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 overflow-y-auto min-h-0 flex-1 pe-1 -me-1">
            <ShareLinkBar shareUrl={shareUrl} />

            {!isAuthenticated ? (
              <GuestNotice onSignInClick={() => setIsAuthOpen(true)} />
            ) : (
              <>
                {canManageRoles ? (
                  <InviteMemberForm
                    onInvite={async (email, role) => {
                      await addMember(email, role);
                    }}
                  />
                ) : null}

                <MemberList
                  members={members}
                  isLoading={isLoading}
                  currentUserEmail={currentUserEmail}
                  canManageRoles={canManageRoles}
                  onRemove={async (userId) => {
                    const target = members.find((m) => m.userId === userId);

                    if (target) {
                      await removeMember(userId, target.email);
                    }
                  }}
                  onUpdateRole={async (userId, role) => {
                    await updateMemberRole(userId, role);
                  }}
                />
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {isAuthOpen ? (
        <Suspense fallback={null}>
          <AuthModal
            open={isAuthOpen}
            onOpenChange={setIsAuthOpen}
            initialMode="login"
          />
        </Suspense>
      ) : null}
    </>
  );
}

export type * from "./types";
