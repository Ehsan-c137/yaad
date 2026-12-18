import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from "react";

import { Button } from "@ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@ui/drawer";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/popover";
import { Ellipsis, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { useMediaQuery } from "@/hooks/use-media-query";
import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

export interface MarkdownOptionItem {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

interface MarkdownOptionsMenuProps {
  /** Title displayed in the menu header bar (e.g. note title or folder name). */
  headerTitle: string;
  /** Leading icon displayed in the menu header bar. */
  headerIcon: ReactNode;
  /** Accessible title used for both the trigger button and the mobile drawer header. */
  optionsLabel: string;
  /** Primary actions rendered before the divider. */
  actions: MarkdownOptionItem[];
  /** Destructive action rendered below the divider. */
  destructiveAction: {
    label: string;
    onSelect: () => void;
  };
  triggerClassName?: string;
}

/**
 * Responsive options menu matching the Pages sidebar dropdown design:
 * desktop glass Popover (`styles.menu` + `styles.menuItem`) and mobile swipe Drawer.
 */
export function MarkdownOptionsMenu({
  headerTitle,
  headerIcon,
  optionsLabel,
  actions,
  destructiveAction,
  triggerClassName,
}: MarkdownOptionsMenuProps) {
  const { t } = useTranslation("common");
  const isMobile = useMediaQuery("(max-width: 640px)");
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();

  const closeMenu = () => {
    setIsOpen(false);
  };

  if (isMobile) {
    return (
      <Drawer
        open={isOpen}
        onOpenChange={setIsOpen}
        swipeDirection="down"
        showSwipeHandle
      >
        <DrawerTrigger
          onClick={(e) => e.stopPropagation()}
          render={
            <OptionsButton label={optionsLabel} className={triggerClassName} />
          }
        />
        <DrawerContent className="p-2.5" aria-labelledby={titleId}>
          <DrawerHeader className="p-0 pb-2">
            <DrawerTitle
              id={titleId}
              className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
            >
              {optionsLabel}
            </DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-1 pb-4">
            <MarkdownOptionsActions
              headerTitle={headerTitle}
              headerIcon={headerIcon}
              actions={actions}
              destructiveAction={destructiveAction}
              onClose={closeMenu}
              isMobile
            />
          </div>
          <DrawerClose
            render={
              <Button type="button" variant="outline" className="w-full">
                {t("close")}
              </Button>
            }
          />
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        onClick={(e) => e.stopPropagation()}
        render={
          <OptionsButton label={optionsLabel} className={triggerClassName} />
        }
      />
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        className={cn(styles.menu, "w-56 rounded-2xl p-1 text-xs shadow-xl")}
      >
        <MarkdownOptionsActions
          headerTitle={headerTitle}
          headerIcon={headerIcon}
          actions={actions}
          destructiveAction={destructiveAction}
          onClose={closeMenu}
        />
      </PopoverContent>
    </Popover>
  );
}

interface MarkdownOptionsActionsProps {
  headerTitle: string;
  headerIcon: ReactNode;
  actions: MarkdownOptionItem[];
  destructiveAction: {
    label: string;
    onSelect: () => void;
  };
  onClose: () => void;
  isMobile?: boolean;
}

function MarkdownOptionsActions({
  headerTitle,
  headerIcon,
  actions,
  destructiveAction,
  onClose,
  isMobile = false,
}: MarkdownOptionsActionsProps) {
  const itemClass = cn(
    styles.menuItem,
    isMobile ? "min-h-[44px] py-3 text-sm" : "py-1.5 text-xs",
    "w-full cursor-pointer justify-start gap-2 text-foreground hover:bg-foreground/6",
  );

  const handleSelect = (callback: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    onClose();
    callback();
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border/40 px-2 py-1.5 text-xs font-medium text-foreground">
        {headerIcon}
        <span className="truncate">{headerTitle}</span>
      </div>

      <div className="flex flex-col gap-0.5 py-1">
        {actions.map((action) => (
          <Button
            key={action.id}
            type="button"
            variant="outline"
            onClick={handleSelect(action.onSelect)}
            className={itemClass}
          >
            {action.icon}
            <span>{action.label}</span>
          </Button>
        ))}

        <div className="my-1 h-px bg-border/40" />

        <Button
          type="button"
          variant="outline"
          onClick={handleSelect(destructiveAction.onSelect)}
          className={cn(
            styles.menuItem,
            isMobile ? "min-h-[44px] py-3 text-sm" : "py-1.5 text-xs",
            "w-full cursor-pointer justify-start gap-2 text-destructive hover:bg-destructive/10",
          )}
        >
          <Trash2 className="size-3.5 shrink-0" />
          <span>{destructiveAction.label}</span>
        </Button>
      </div>
    </div>
  );
}

interface OptionsButtonProps extends Omit<
  ComponentPropsWithoutRef<typeof Button>,
  "children" | "size" | "variant"
> {
  label: string;
}

function OptionsButton({
  label,
  className,
  onClick,
  ...props
}: OptionsButtonProps) {
  return (
    <Button
      type="button"
      title={label}
      aria-label={label}
      variant="ghost"
      size="icon-xs"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className={cn(
        "relative flex size-5 items-center justify-center rounded-sm",
        "text-muted-foreground transition-colors",
        "hover:bg-foreground/8 hover:text-foreground",
        "after:absolute after:-inset-3 after:content-['']",
        className,
      )}
      {...props}
    >
      <Ellipsis className="size-3.5" />
    </Button>
  );
}
