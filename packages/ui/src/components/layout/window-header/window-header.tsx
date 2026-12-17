import { TooltipProvider } from "@ui/tooltip";
import { WINDOW_HEADER_HEIGHT } from "@yaad/core/constants/sizes";

import { useMediaQuery } from "@/hooks/use-media-query";

import { SidebarToggleButton } from "../breadcrumb/sidebar-button";
import { useMobileHeaderSlot } from "./mobile-header-slot";
import { TabList } from "./tab-list/tab-list";
import { WindowHeaderActions } from "./window-header-actions";

export function WindowHeader() {
  const isMobile = useMediaQuery("(max-width: 624px)");
  const { setSlotElement } = useMobileHeaderSlot();

  if (isMobile) {
    return (
      <TooltipProvider delay={400}>
        <header
          className="relative z-20 flex h-10 w-full shrink-0 items-center justify-between border-b border-border/40 bg-background/90 px-2.5 [app-region:drag]"
          data-tauri-drag-region
        >
          <SidebarToggleButton />
          <div
            ref={setSlotElement}
            data-testid="mobile-header-actions-slot"
            data-tauri-no-drag-region="true"
            className="flex items-center gap-0.5 [app-region:no-drag]"
          />
        </header>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delay={400}>
      <header
        style={{
          height: `${WINDOW_HEADER_HEIGHT}px`,
        }}
        className="relative z-20 flex w-full shrink-0 items-center justify-between bg-transparent px-1 [app-region:drag]"
        data-tauri-drag-region
      >
        <div
          className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden pr-2 pl-1 [app-region:drag]"
          data-tauri-drag-region
        >
          <SidebarToggleButton />

          <TabList />
        </div>

        <WindowHeaderActions />
      </header>
    </TooltipProvider>
  );
}
