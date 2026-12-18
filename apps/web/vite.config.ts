import type { Plugin } from "vite";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
// import { analyzer } from "vite-bundle-analyzer";
import viteCompression from "vite-plugin-compression";
import { VitePWA } from "vite-plugin-pwa";

function atAliasPlugin(appSrc: string, uiSrc: string, coreSrc: string): Plugin {
  const cache = new Map<string, string | null>();
  const exts = ["", ".tsx", ".ts", ".jsx", ".js", ".json", ".css"];
  const indexFiles = ["index.tsx", "index.ts", "index.jsx", "index.js"];

  function tryResolveFile(baseDir: string, subPath: string): string | null {
    const target = path.resolve(baseDir, subPath);

    for (const ext of exts) {
      const file = target + ext;

      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        return file;
      }
    }

    for (const idx of indexFiles) {
      const file = path.join(target, idx);

      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        return file;
      }
    }

    return null;
  }

  return {
    name: "vite-plugin-at-alias",
    enforce: "pre" as const,
    resolveId(source: string, importer?: string) {
      if (!source.startsWith("@/")) return null;
      const subPath = source.slice(2);
      const cacheKey = `${importer ?? ""}:${source}`;
      if (cache.has(cacheKey)) return cache.get(cacheKey);

      const preferredDirs: string[] = [];

      if (importer?.includes("/packages/ui/")) {
        preferredDirs.push(uiSrc, appSrc, coreSrc);
      } else if (importer?.includes("/packages/core/")) {
        preferredDirs.push(coreSrc, appSrc, uiSrc);
      } else {
        preferredDirs.push(appSrc, uiSrc, coreSrc);
      }

      for (const dir of preferredDirs) {
        const resolved = tryResolveFile(dir, subPath);

        if (resolved) {
          cache.set(cacheKey, resolved);
          return resolved;
        }
      }

      cache.set(cacheKey, null);
      return null;
    },
  };
}

function removeManifestFromLanding(): Plugin {
  return {
    name: "remove-manifest-from-landing",
    enforce: "post",
    generateBundle(_, bundle) {
      const htmlFile = bundle["index.html"];

      if ("source" in htmlFile && typeof htmlFile.source === "string") {
        htmlFile.source = htmlFile.source.replace(
          /<link rel="manifest"[^>]*>/g,
          "",
        );
      }
    },
  };
}

function mpaDevPlugin(): Plugin {
  return {
    name: "mpa-dev-plugin",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url?.split("?")[0] ?? "";

        if (
          url === "/app" ||
          url.startsWith("/app/") ||
          url.startsWith("/workspace") ||
          url === "/calendar" ||
          url.startsWith("/calendar/") ||
          url === "/markdown" ||
          url.startsWith("/markdown/")
        ) {
          req.url = "/app.html";
        }

        next();
      });
    },
  };
}

function optimizeLucideImportsPlugin(): Plugin {
  const iconMap = new Map<string, string>();
  let initialized = false;

  function ensureIconMap() {
    if (initialized) return;
    initialized = true;

    const candidates = [
      path.resolve(
        import.meta.dirname,
        "../../packages/ui/node_modules/lucide-react/dist/esm",
      ),
      path.resolve(
        import.meta.dirname,
        "../../node_modules/lucide-react/dist/esm",
      ),
    ];

    const esmDir = candidates.find((dir) =>
      fs.existsSync(path.join(dir, "lucide-react.mjs")),
    );

    if (!esmDir) return;

    const entryContent = fs.readFileSync(
      path.join(esmDir, "lucide-react.mjs"),
      "utf8",
    );
    const exportLineRegex =
      /export\s*\{([^}]+)\}\s*from\s*["'](\.\/icons\/[^"']+)["'];?/g;

    for (const match of entryContent.matchAll(exportLineRegex)) {
      const specifiers = match[1];
      const relPath = match[2];
      const absIconPath = path.resolve(esmDir, relPath);

      for (const spec of specifiers.split(",")) {
        const parts = spec.trim().split(/\s+as\s+/);
        const exportedName = (parts[1] ?? parts[0])?.trim();

        if (exportedName) {
          iconMap.set(exportedName, absIconPath);
        }
      }
    }
  }

  return {
    name: "vite-plugin-optimize-lucide-imports",
    enforce: "pre",
    transform(code: string, id: string) {
      if (id.includes("node_modules") || !code.includes("lucide-react")) {
        return null;
      }

      if (!/\.(?:jsx?|mjs|tsx?)$/.test(id.split("?")[0] ?? "")) {
        return null;
      }

      ensureIconMap();

      if (iconMap.size === 0) return null;

      let changed = false;
      const importRegex =
        /import\s*\{([^}]+)\}\s*from\s*["']lucide-react["'];?/g;

      const transformed = code.replace(importRegex, (fullMatch, specs) => {
        const directImports: string[] = [];
        const remainingSpecs: string[] = [];

        for (const rawSpec of String(specs).split(",")) {
          const spec = rawSpec.trim();
          if (!spec) continue;

          if (spec.startsWith("type ")) {
            remainingSpecs.push(spec);
            continue;
          }

          const [importedRaw, aliasRaw] = spec.split(/\s+as\s+/);
          const importedName = importedRaw.trim();
          const localName = (aliasRaw ?? importedName).trim();
          const iconPath = iconMap.get(importedName);

          if (iconPath) {
            directImports.push(
              `import ${localName} from ${JSON.stringify(iconPath)};`,
            );
          } else {
            remainingSpecs.push(spec);
          }
        }

        if (directImports.length === 0) {
          return fullMatch;
        }

        changed = true;

        if (remainingSpecs.length > 0) {
          directImports.push(
            `import { ${remainingSpecs.join(", ")} } from "lucide-react";`,
          );
        }

        return directImports.join("\n");
      });

      return changed ? { code: transformed, map: null } : null;
    },
  };
}

export default defineConfig(() => ({
  plugins: [
    atAliasPlugin(
      path.resolve(import.meta.dirname, "src"),
      path.resolve(import.meta.dirname, "../../packages/ui/src"),
      path.resolve(import.meta.dirname, "../../packages/core/src"),
    ),
    optimizeLucideImportsPlugin(),
    viteCompression({ algorithm: "brotliCompress" }),
    react(),
    tailwindcss(),
    VitePWA({
      injectRegister: false,
      registerType: "autoUpdate",
      includeAssets: [
        "favicon.ico",
        "favicon-16x16.png",
        "favicon-32x32.png",
        "apple-touch-icon.png",
        "android-chrome-192x192.png",
        "android-chrome-512x512.png",
        "tauri.svg",
      ],
      manifest: {
        name: "Yaad",
        short_name: "Yaad",
        description: "Personal knowledge base and visual notes",
        theme_color: "#ffffff",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: "/app",
        scope: "/",
        icons: [
          {
            src: "/favicon-16x16.png",
            sizes: "16x16",
            type: "image/png",
          },
          {
            src: "/favicon-32x32.png",
            sizes: "32x32",
            type: "image/png",
          },
          {
            src: "/android-chrome-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/android-chrome-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/android-chrome-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/apple-touch-icon.png",
            sizes: "180x180",
            type: "image/png",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: "/app.html",
        navigateFallbackDenylist: [/^\/$/, /^\/landing$/, /^\/index\.html$/],
      },
    }),
    removeManifestFromLanding(),
    mpaDevPlugin(),
  ],
  build: {
    rollupOptions: {
      input: {
        landing: path.resolve(import.meta.dirname, "index.html"),
        app: path.resolve(import.meta.dirname, "app.html"),
      },
    },
  },
  resolve: {
    alias: [
      {
        find: "@ui",
        replacement: path.resolve(
          import.meta.dirname,
          "../../packages/ui/src/components/ui",
        ),
      },
      {
        find: "@yaad/core",
        replacement: path.resolve(
          import.meta.dirname,
          "../../packages/core/src",
        ),
      },
      {
        find: "@yaad/ui",
        replacement: path.resolve(import.meta.dirname, "../../packages/ui/src"),
      },
    ],
  },
  clearScreen: false,
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: true as const,
    proxy: {
      "/auth": "http://localhost:3000",
      "/workspaces": "http://localhost:3000",
      "/sync": "http://localhost:3000",
      "/api": "http://localhost:3000",
      "/collab": {
        target: "ws://localhost:3000",
        ws: true,
      },
    },
  },
}));
