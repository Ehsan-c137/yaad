import type { SidebarPageItem } from "@yaad/core/store/use-sidebar-store";

import { useSidebarStore } from "@yaad/core/store/use-sidebar-store";
import { useMemo } from "react";

export function useBookmarkedPages() {
  const pages = useSidebarStore((state) => state.pages);

  return useMemo(
    () =>
      Object.values(pages).filter(
        (page): page is SidebarPageItem =>
          page!.isBookmarked! && !page!.isDeleted!,
      ),
    [pages],
  );
}
