import { WorkspaceLayoutSkeleton } from "@ui/skeleton";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";

interface WorkspaceInitializerProps {
  children: React.ReactNode;
}

let initPromise: Promise<void> | null = null;

export function WorkspaceInitializer({ children }: WorkspaceInitializerProps) {
  const { pathname } = useLocation();
  const [isHydrated, setIsHydrated] = useState(false);
  const loadInitialWorkspaces = useWorkspaceStore(
    (state) => state.loadInitialWorkspaces,
  );
  const isTauri =
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
  const isLanding = !isTauri && (pathname === "/" || pathname === "/landing");

  useEffect(() => {
    if (isLanding) {
      setIsHydrated(true);
      return;
    }

    let isMounted = true;

    async function boot() {
      try {
        // Initialize workspaces once per app load (seeds default workspace if empty)
        if (!initPromise) {
          initPromise = loadInitialWorkspaces().catch((error) => {
            initPromise = null;
            throw error;
          });
        }

        await initPromise;
      } catch (error) {
        console.error("[WorkspaceInitializer] Initialization failed:", error);
      } finally {
        if (isMounted) {
          setIsHydrated(true);
        }
      }
    }

    void boot();

    return () => {
      isMounted = false;
    };
  }, [loadInitialWorkspaces, isLanding]);

  // Prevent UI flashing or hydration mismatch while reading from IndexedDB
  if (!isHydrated && !isLanding) {
    return <WorkspaceLayoutSkeleton />;
  }

  return <>{children}</>;
}
