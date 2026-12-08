import "@/i18n";
import type { WindowControls } from "@/context/platform-context";

import { useMemo } from "react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { PlatformProvider } from "@/context/platform-context";

import { ErrorBoundary } from "./error-boundary";
import { MotionProvider } from "./motion-provider";
import { ThemeProvider } from "./theme-provider";
import { WorkspaceInitializer } from "./workspace-initializer";

export interface ProvidersProps {
  children: React.ReactNode;
  windowControls?: WindowControls;
}

export function Providers({ children, windowControls }: ProvidersProps) {
  const platformValue = useMemo(
    () => ({ isDesktop: Boolean(windowControls), windowControls }),
    [windowControls],
  );

  return (
    <ErrorBoundary>
      <PlatformProvider value={platformValue}>
        <ThemeProvider />
        <MotionProvider />
        <WorkspaceInitializer>
          <TooltipProvider delay={200}>{children}</TooltipProvider>
        </WorkspaceInitializer>
      </PlatformProvider>
    </ErrorBoundary>
  );
}
