/* eslint-disable perfectionist/sort-imports */
"use client";

import { Button } from "@ui/button";
import { styles } from "@/lib/design-token";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { UserRound } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { SettingsRow } from "../settings-row";

const WelcomeModal = lazy(() =>
  import("@/components/onboarding/welcome-modal").then((m) => ({
    default: m.WelcomeModal,
  })),
);

export function AccountSection() {
  const { t } = useTranslation(["settings", "common"]);
  const userName = useUserStore((state) => state.userName);
  const [isEditOpen, setIsEditOpen] = useState(false);

  return (
    <>
      <p className={cn(styles.sectionLabel, "px-5 pt-3 pb-1")}>
        {t("settings:account")}
      </p>

      <SettingsRow
        icon={<UserRound className="size-3.5" strokeWidth={1.5} />}
        title={userName ?? t("settings:addYourName")}
        subtitle={
          userName
            ? t("settings:profileAppears")
            : t("settings:personalizeWorkspace")
        }
        control={
          <Button
            variant="outline"
            size="xs"
            className="rounded-sm"
            onClick={() => setIsEditOpen(true)}
            aria-label={
              userName ? t("settings:editYourName") : t("settings:addYourName")
            }
          >
            {userName ? t("common:edit") : t("common:add")}
          </Button>
        }
      />

      {isEditOpen ? (
        <Suspense fallback={null}>
          <WelcomeModal open={isEditOpen} onOpenChange={setIsEditOpen} />
        </Suspense>
      ) : null}
    </>
  );
}
