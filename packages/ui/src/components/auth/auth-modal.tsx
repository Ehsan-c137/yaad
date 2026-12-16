"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import type { AuthModalProps, AuthMode } from "./types";

import { ServerUrlConfig } from "./server-url-config";

const LoginForm = lazy(() =>
  import("./login-form").then((m) => ({ default: m.LoginForm })),
);

const RegisterForm = lazy(() =>
  import("./register-form").then((m) => ({ default: m.RegisterForm })),
);

export function AuthModal({
  open,
  onOpenChange,
  initialMode = "login",
  authService,
}: AuthModalProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);

    if (open) {
      setMode(initialMode);
    }
  }

  const currentView =
    mode === "register"
      ? {
          title: t("createAccount"),
          description: t("createAccountDesc"),
          component: RegisterForm,
        }
      : {
          title: t("welcomeBack"),
          description: t("welcomeBackDesc"),
          component: LoginForm,
        };
  const ActiveFormComponent = currentView.component;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-4xl p-4">
        <DialogHeader className="flex flex-col items-center text-center">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight">
            {currentView.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {currentView.description}
          </DialogDescription>
        </DialogHeader>

        {/* Mode Switcher Pill */}
        <div className="flex w-full items-center rounded-lg bg-muted/60 p-1 border border-border/40">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 rounded-sm py-1.5 text-xs font-medium transition-all ${
              mode === "login"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("signIn")}
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 rounded-sm py-1.5 text-xs font-medium transition-all ${
              mode === "register"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("createAccount")}
          </button>
        </div>

        <ServerUrlConfig />

        <Suspense fallback={null}>
          <ActiveFormComponent
            onSuccess={() => onOpenChange(false)}
            onSwitchMode={setMode}
            authService={authService}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}

export type * from "./types";
