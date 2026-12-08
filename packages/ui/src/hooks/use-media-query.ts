import { useCallback, useSyncExternalStore } from "react";

const breakpoints = {
  sm: "(min-width: 640px)",
  md: "(min-width: 768px)",
  lg: "(min-width: 1024px)",
  xl: "(min-width: 1280px)",
  "2xl": "(min-width: 1536px)",
} as const;

type Breakpoint = keyof typeof breakpoints;

interface MediaQuerySubscription {
  mql: MediaQueryList;
  matches: boolean;
  listeners: Set<() => void>;
  handleChange: (e: MediaQueryListEvent) => void;
}

const mediaQueryRegistry = new Map<string, MediaQuerySubscription>();

function getOrCreateEntry(mediaQuery: string): MediaQuerySubscription {
  let entry = mediaQueryRegistry.get(mediaQuery);

  if (!entry) {
    const mql = window.matchMedia(mediaQuery);
    const listeners = new Set<() => void>();
    const newEntry: MediaQuerySubscription = {
      mql,
      matches: mql.matches,
      listeners,
      handleChange: (e: MediaQueryListEvent) => {
        newEntry.matches = e.matches;
        listeners.forEach((listener) => listener());
      },
    };
    mql.addEventListener("change", newEntry.handleChange);
    mediaQueryRegistry.set(mediaQuery, newEntry);
    entry = newEntry;
  }

  return entry;
}

export function useMediaQuery(query: (string & {}) | Breakpoint): boolean {
  const mediaQuery = (breakpoints as Record<string, string>)[query] ?? query;

  const subscribe = useCallback(
    (callback: () => void) => {
      if (typeof window === "undefined") {
        return () => undefined;
      }

      const entry = getOrCreateEntry(mediaQuery);
      entry.listeners.add(callback);

      return () => {
        entry.listeners.delete(callback);

        if (entry.listeners.size === 0) {
          entry.mql.removeEventListener("change", entry.handleChange);
          mediaQueryRegistry.delete(mediaQuery);
        }
      };
    },
    [mediaQuery],
  );

  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined") return false;
    const existing = mediaQueryRegistry.get(mediaQuery);
    return existing ? existing.matches : window.matchMedia(mediaQuery).matches;
  }, [mediaQuery]);

  const getServerSnapshot = useCallback(() => false, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
