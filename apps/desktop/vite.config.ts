import type { Plugin } from "vite";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

function atAliasPlugin(appSrc: string, uiSrc: string, coreSrc: string) {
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
      /export\s*\{([^}]+)\}\s*from\s*['"](\.\/icons\/[^'"]+)['"];?/g;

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

      if (!/\.(?:tsx?|jsx?|mjs)$/.test(id.split("?")[0] ?? "")) {
        return null;
      }

      ensureIconMap();

      if (iconMap.size === 0) return null;

      let changed = false;
      const importRegex =
        /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"];?/g;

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
      path.resolve(__dirname, "src"),
      path.resolve(__dirname, "../../packages/ui/src"),
      path.resolve(__dirname, "../../packages/core/src"),
    ),
    optimizeLucideImportsPlugin(),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      {
        find: "@ui",
        replacement: path.resolve(
          __dirname,
          "../../packages/ui/src/components/ui",
        ),
      },
      {
        find: "@yaad/core",
        replacement: path.resolve(__dirname, "../../packages/core/src"),
      },
      {
        find: "@yaad/ui",
        replacement: path.resolve(__dirname, "../../packages/ui/src"),
      },
    ],
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host ?? "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
