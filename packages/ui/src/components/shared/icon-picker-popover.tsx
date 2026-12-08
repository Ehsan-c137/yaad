"use client";

import type { ChangeEvent } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@ui/popover";
import { Sparkles, Trash2 } from "lucide-react";
import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { styles } from "@/lib/design-token";
import { cn } from "@/lib/utils";

const COMMON_EMOJIS = [
  "📝",
  "📁",
  "🚀",
  "⚡",
  "💡",
  "🔥",
  "🎯",
  "✨",
  "💻",
  "🛠️",
  "📚",
  "📌",
  "🏠",
  "🌍",
  "📊",
  "📈",
  "🔒",
  "🎉",
  "✅",
  "❤️",
  "🧠",
];

const EmojiGrid = memo(
  ({
    search,
    onSelectIcon,
    closePopover,
  }: {
    search: string;
    onSelectIcon: (icon: string) => void;
    closePopover: () => void;
  }) => {
    const filteredEmojis = useMemo(() => {
      return COMMON_EMOJIS.filter((emoji) => emoji.includes(search));
    }, [search]);

    return (
      <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto pe-1">
        {filteredEmojis.length === 0 && !!search && (
          <button
            type="button"
            onClick={() => {
              onSelectIcon(search);
              closePopover();
            }}
            className="flex size-8 items-center justify-center rounded-md text-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
            style={{
              fontFamily:
                '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
            }}
          >
            {search}
          </button>
        )}
        {filteredEmojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onSelectIcon(emoji);
              closePopover();
            }}
            className="flex size-8 items-center justify-center rounded-md text-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
            style={{
              fontFamily:
                '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
            }}
          >
            {emoji}
          </button>
        ))}
      </div>
    );
  },
);

EmojiGrid.displayName = "EmojiGrid";

interface IconPickerPopoverProps {
  currentIcon: string | undefined;
  onSelectIcon: (icon: string) => void;
  onRemoveIcon?: () => void;
  triggerAriaLabel?: string;
  triggerClassName?: string;
  children: React.ReactNode;
}

export function IconPickerPopover({
  currentIcon,
  onSelectIcon,
  onRemoveIcon,
  triggerAriaLabel,
  triggerClassName,
  children,
}: IconPickerPopoverProps) {
  const { t } = useTranslation("editor");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [open, setOpen] = useState(false);

  const handleRandomIcon = () => {
    const randomEmoji =
      COMMON_EMOJIS[Math.floor(Math.random() * COMMON_EMOJIS.length)];
    onSelectIcon(randomEmoji);
    setOpen(false);
  };

  const handleIconChange = (
    e: ChangeEvent<HTMLInputElement, HTMLInputElement>,
  ) => {
    setSearch(e.target.value);
  };

  const closePopover = useCallback(() => setOpen(false), []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn("text-4xl", triggerClassName)}
        aria-label={triggerAriaLabel}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        className={cn("w-72 rounded-3xl p-3", styles.menu)}
        align="start"
      >
        <div className="space-y-3">
          <Input
            placeholder={t("searchEmoji")}
            value={search}
            onChange={handleIconChange}
            className="h-8 rounded-lg text-xs"
          />

          <div className="flex items-center justify-between gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRandomIcon}
              className="flex h-7 flex-1 items-center gap-1.5 rounded-lg text-xs"
            >
              <Sparkles className="size-3 text-amber-500" />
              <span>{t("random")}</span>
            </Button>
            {currentIcon && onRemoveIcon && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onRemoveIcon();
                  setOpen(false);
                }}
                className="h-7 rounded-lg text-xs text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
              >
                <Trash2 className="me-1 size-3" />
                <span>{t("remove")}</span>
              </Button>
            )}
          </div>

          <EmojiGrid
            search={deferredSearch}
            onSelectIcon={onSelectIcon}
            closePopover={closePopover}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
