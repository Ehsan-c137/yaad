import { sanitizeMarkdownFilename } from "@yaad/core/lib/markdown/markdown-links";

/**
 * Triggers a browser download of a single Markdown note as a `.md` file.
 */
export function downloadMarkdownFile(title: string, content: string): void {
  const filename = sanitizeMarkdownFilename(title);
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
