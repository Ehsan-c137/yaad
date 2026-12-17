import { RouteContentSkeleton } from "@ui/skeleton";
import { useUserStore } from "@yaad/core/store/use-user-store";
import { lazy, Suspense } from "react";
import { Outlet, useSearchParams } from "react-router";

import { BottomMobileNav } from "./bottom-mobile-nav";
import { Sidebar } from "./sidebar/sidebar";
import { MobileHeaderSlotProvider } from "./window-header/mobile-header-slot";
import { WindowHeader } from "./window-header/window-header";

const SidePeekPanel = lazy(() =>
  import("../editor/side-panel/side-peek-panel").then((m) => ({
    default: m.SidePeekPanel,
  })),
);

const WelcomeModal = lazy(() =>
  import("../onboarding/welcome-modal").then((m) => ({
    default: m.WelcomeModal,
  })),
);

export function MainLayout({ children }: { children?: React.ReactNode }) {
  const [searchParams] = useSearchParams();
  const isSidePeekOpen = searchParams.has("peek");
  const shouldShowOnboarding = useUserStore(
    (s) => s._hasHydrated && !s.hasOnboarded,
  );

  return (
    <MobileHeaderSlotProvider>
      <div className="flex h-dvh flex-col overflow-hidden bg-muted/40 text-foreground dark:bg-black/40">
        <WindowHeader />
        <div className="flex min-h-0 flex-1 overflow-hidden p-0 md:p-2 md:pt-0">
          <Sidebar />
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-background md:rounded-2xl md:border md:border-border/70 md:shadow-xs dark:md:border-white/8 dark:md:shadow-black/25">
            <main className="flex min-h-0 flex-1 scroll-fade overflow-hidden">
              <div className="flex h-full min-h-0 w-full flex-1 overflow-y-auto">
                <Suspense fallback={<RouteContentSkeleton />}>
                  {children ?? <Outlet />}
                </Suspense>
              </div>
            </main>
            <BottomMobileNav />
          </div>
          {isSidePeekOpen ? (
            <Suspense fallback={null}>
              <SidePeekPanel />
            </Suspense>
          ) : null}
        </div>
        {shouldShowOnboarding ? (
          <Suspense fallback={null}>
            <WelcomeModal />
          </Suspense>
        ) : null}
      </div>
    </MobileHeaderSlotProvider>
  );
}
