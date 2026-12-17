import type { Tag } from "@yaad/core/types/document";

import { useEditorPermissions } from "@/context/use-editor-permissions";
import { useDocumentStore } from "@/hooks/editor/use-document-store-ui";
import { cn } from "@/lib/utils";

import { TagList } from "../tags/tag-list";

const EMPTY_TAGS: Tag[] = [];

export function PageHeaderTags({ className }: { className?: string } = {}) {
  const { isReadOnly } = useEditorPermissions();
  const rootBlock = useDocumentStore((state) => {
    const doc = state.currentDocument;
    if (!doc?.blocks) return undefined;
    const rootId = doc.rootBlockId || "root";
    return doc.blocks[rootId] ?? doc.blocks.root;
  });
  const currentDocId = useDocumentStore(
    (state) => state.currentDocument?.id ?? "",
  );
  const addTagToBlock = useDocumentStore((state) => state.addTagToBlock);
  const removeTagFromBlock = useDocumentStore(
    (state) => state.removeTagFromBlock,
  );

  if (!rootBlock) return null;

  return (
    <div className={cn("mb-4 flex items-center", className)}>
      <TagList
        tags={rootBlock.tags ?? EMPTY_TAGS}
        readOnly={isReadOnly}
        onAddTag={(tag) => {
          if (isReadOnly) return;
          void addTagToBlock(rootBlock.id, currentDocId, tag);
        }}
        onRemoveTag={(tagId) => {
          if (isReadOnly) return;
          void removeTagFromBlock(rootBlock.id, currentDocId, tagId);
        }}
      />
    </div>
  );
}
