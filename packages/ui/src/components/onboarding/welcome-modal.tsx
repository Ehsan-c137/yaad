"use client";

import { Button } from "@ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Input } from "@ui/input";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface WelcomeModalProps {
  /**
   * Controlled open state — used when the modal is opened from elsewhere
   * (e.g. Settings → Account). When omitted, the modal auto-opens on first run.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function WelcomeModal({ open, onOpenChange }: WelcomeModalProps) {
  const { t } = useTranslation(["settings", "common"]);
  const isControlled = open !== undefined && onOpenChange !== undefined;

  const hasHydrated = useUserStore((state) => state._hasHydrated);
  const hasOnboarded = useUserStore((state) => state.hasOnboarded);
  const storedName = useUserStore((state) => state.userName);
  const setUserName = useUserStore((state) => state.setUserName);
  const completeOnboarding = useUserStore((state) => state.completeOnboarding);

  const [internalOpen, setInternalOpen] = useState(false);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);
  const [name, setName] = useState(storedName ?? "");

  if (!isControlled && hasHydrated && !hasOnboarded && !hasAutoOpened) {
    setHasAutoOpened(true);
    setInternalOpen(true);
  }

  const dialogOpen = isControlled ? open : internalOpen;
  const [prevDialogOpen, setPrevDialogOpen] = useState(dialogOpen);

  if (dialogOpen !== prevDialogOpen) {
    setPrevDialogOpen(dialogOpen);

    if (dialogOpen) {
      setName(storedName ?? "");
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isControlled) {
      setInternalOpen(nextOpen);

      // Dismissing the intro (skip, escape, overlay click) resolves onboarding
      // so it never nags again — the name can be added later in Settings.
      if (!nextOpen) {
        completeOnboarding();
      }
    }

    onOpenChange?.(nextOpen);
  };

  const handleSubmit = (event: React.ChangeEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = name.trim();
    setUserName(trimmedName ? trimmedName : null);
    completeOnboarding();

    handleOpenChange(false);
  };

  return (
    <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-labelledby="welcome-modal-title"
        className="max-w-sm gap-4 rounded-4xl p-5 text-center"
        showCloseButton={isControlled}
      >
        <DialogHeader className="items-center gap-3">
          <span
            aria-hidden="true"
            className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-(--accent-blue-subtle) text-(--accent-blue)"
          >
            <Sparkles className="size-5" strokeWidth={1.5} />
          </span>

          <DialogTitle
            id="welcome-modal-title"
            className="text-lg font-semibold tracking-tight"
          >
            {isControlled ? t("settings:yourName") : t("settings:welcomeTitle")}
          </DialogTitle>

          <DialogDescription className="mx-auto max-w-64 text-balance">
            {isControlled
              ? t("settings:yourNameSubtitle")
              : t("settings:welcomeSubtitle")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <Input
            aria-label={t("settings:yourName")}
            autoComplete="off"
            maxLength={40}
            placeholder={t("settings:yourName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-9 rounded-sm text-center"
          />

          <Button type="submit" size="lg" className="mt-1 w-full">
            {isControlled ? t("common:save") : t("common:continue")}
          </Button>

          {!isControlled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full rounded-sm text-muted-foreground"
              onClick={() => handleOpenChange(false)}
            >
              {t("common:skipForNow")}
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
