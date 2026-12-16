/**
 * Dynamic resolution of API and WebSocket URLs based on runtime environment:
 * 1. User-configured runtime server URL (persisted for desktop/mobile clients)
 * 2. Explicit environment variables (VITE_API_URL / VITE_WS_URL)
 * 3. Browser / Web: Same-origin (proxied via Nginx or reverse proxy)
 * 4. Tauri Desktop / Node: Localhost fallback
 */

const SERVER_URL_STORAGE_KEY = "yaad-server-url";

export function isTauriEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "__TAURI_INTERNALS__" in window ||
    window.location.protocol === "tauri:" ||
    window.location.hostname === "tauri.localhost"
  );
}

/**
 * Validates and normalizes a user-provided server base URL (http or https, no trailing slash).
 */
export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Server URL cannot be empty");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "Please enter a valid URL (e.g. https://notes.example.com)",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Server URL must start with http:// or https://");
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
}

/**
 * Reads the persisted runtime server URL override, if set and valid.
 */
export function getConfiguredServerUrl(): string | null {
  if (typeof globalThis.localStorage === "undefined") return null;

  try {
    const raw = globalThis.localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (!raw?.trim()) return null;
    return normalizeServerUrl(raw);
  } catch {
    return null;
  }
}

/**
 * Persists or clears the runtime server URL override for remote syncing.
 */
export function setConfiguredServerUrl(url: string | null): string | null {
  if (typeof globalThis.localStorage === "undefined") return null;

  if (!url?.trim()) {
    try {
      globalThis.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return null;
  }

  const normalized = normalizeServerUrl(url);

  try {
    globalThis.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  return normalized;
}

export function getDefaultApiBaseUrl(): string {
  // 1. User-configured runtime server URL
  const configured = getConfiguredServerUrl();
  if (configured) {
    return configured;
  }

  // 2. Explicit Vite env
  // @ts-ignore -- Vite injects `import.meta.env` at build time.
  if (import.meta?.env?.VITE_API_URL) {
    // @ts-ignore -- Vite injects `import.meta.env` at build time.
    return String(import.meta.env.VITE_API_URL).replace(/\/+$/, "");
  }

  // 3. Explicit Node env
  if (typeof process !== "undefined" && process.env?.VITE_API_URL) {
    return process.env.VITE_API_URL.replace(/\/+$/, "");
  }

  // 4. Web browser environment (unless running inside Tauri desktop/mobile)
  if (
    typeof window !== "undefined" &&
    window.location?.origin &&
    !isTauriEnvironment()
  ) {
    return window.location.origin;
  }

  // 5. Default fallback for local dev / desktop
  return "http://localhost:3000";
}

export function getDefaultWsUrl(path = "/collab"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  // 1. User-configured runtime server URL
  const configured = getConfiguredServerUrl();
  if (configured) {
    return `${configured.replace(/^http/, "ws")}${normalizedPath}`;
  }

  // 2. Explicit Vite env
  // @ts-ignore -- Vite injects `import.meta.env` at build time.
  if (import.meta?.env?.VITE_WS_URL) {
    // @ts-ignore -- Vite injects `import.meta.env` at build time.
    const raw = String(import.meta.env.VITE_WS_URL);
    if (normalizedPath === "/collab") return raw;
    return raw.replace(/\/collab\/?$/, "") + normalizedPath;
  }

  // 3. Web browser environment (unless running inside Tauri desktop/mobile)
  if (
    typeof window !== "undefined" &&
    window.location?.host &&
    !isTauriEnvironment()
  ) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}${normalizedPath}`;
  }

  // 4. Default fallback for local dev / desktop
  return `ws://localhost:3000${normalizedPath}`;
}

export function getDefaultChatWsUrl(): string {
  return getDefaultWsUrl("/chat");
}
