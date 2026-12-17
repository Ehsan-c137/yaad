import { Button } from "@ui/button";
import { LogIn, MessageCircle } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { isDevPreviewEnvironment } from "./mock-chat-data";

const AuthModal = lazy(() =>
  import("../auth/auth-modal").then((m) => ({ default: m.AuthModal })),
);

export function ChatUnauthenticated({
  onPreviewMock,
}: {
  onPreviewMock?: () => void;
} = {}) {
  const { t } = useTranslation();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const showMockPreview = Boolean(onPreviewMock && isDevPreviewEnvironment());

  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center p-6">
      <div className="flex max-w-xs flex-col items-center text-center">
        <MessageCircle
          className="mb-3 size-8 text-muted-foreground/50"
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <h1 className="text-base font-medium tracking-tight text-foreground">
          {t("signInToUseChat")}
        </h1>

        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {t("signInToUseChatDesc")}
        </p>

        <Button
          type="button"
          size="pill"
          onClick={() => setIsAuthOpen(true)}
          className="mt-5 gap-2 rounded-full px-6"
        >
          <LogIn className="size-4" />
          <span>{t("signIn")}</span>
        </Button>

        {showMockPreview ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onPreviewMock}
            className="mt-2 text-xs text-muted-foreground"
          >
            Preview mock messages
          </Button>
        ) : null}
      </div>

      {isAuthOpen ? (
        <Suspense fallback={null}>
          <AuthModal
            open={isAuthOpen}
            onOpenChange={setIsAuthOpen}
            initialMode="login"
          />
        </Suspense>
      ) : null}
    </div>
  );
}
