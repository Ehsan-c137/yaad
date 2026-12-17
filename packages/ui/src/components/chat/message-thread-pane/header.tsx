import type { ChatConversation } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { ArrowLeft, Hash, Search, Users, X } from "lucide-react";

import { cn } from "@/lib/utils";

import {
  getAvatarColorClass,
  getConversationDisplayTitle,
  getConversationSubtitle,
  getInitials,
} from "../chat-helpers";

interface HeaderProps {
  onBack: () => void;
  currentUserId: string;
  conversation: ChatConversation;
  searchQuery?: string;
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
  onSearchQueryChange?: (value: string) => void;
  onOpenMembers?: () => void;
}

export function Header({
  onBack,
  currentUserId,
  conversation,
  searchQuery = "",
  isSearchOpen = false,
  onToggleSearch,
  onSearchQueryChange,
  onOpenMembers,
}: HeaderProps) {
  const title = getConversationDisplayTitle(conversation, currentUserId);
  const subtitle = getConversationSubtitle(conversation, currentUserId);
  const avatarBg = getAvatarColorClass(conversation.id);
  const canOpenMembers =
    conversation.type !== "direct" && Boolean(onOpenMembers);

  const infoContent = (
    <>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white",
          avatarBg,
        )}
        aria-hidden="true"
      >
        {conversation.type === "workspace" ? (
          <Hash className="size-4" />
        ) : conversation.type === "group" ? (
          <Users className="size-4" />
        ) : (
          getInitials(title)
        )}
      </span>

      <div className="min-w-0 text-left">
        <h2 className="truncate text-sm leading-tight font-semibold">
          {title}
        </h2>
        {subtitle ? (
          <p className="truncate text-[11px] leading-tight text-muted-foreground">
            {subtitle}
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 px-3 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-10 shrink-0 rounded-full border border-border/50 bg-background/75 backdrop-blur-xl hover:bg-background/90 md:hidden dark:border-white/12 dark:bg-[#1a1c22]/80 dark:hover:bg-[#23262f]/90"
            onClick={onBack}
            aria-label="Back to conversations"
          >
            <ArrowLeft className="size-4.5" />
          </Button>

          {canOpenMembers ? (
            <button
              type="button"
              onClick={onOpenMembers}
              aria-label={`Open ${title} members`}
              className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-full border border-border/50 bg-background/75 py-1 pr-4 pl-1.5 backdrop-blur-xl transition-colors hover:bg-background/90 dark:border-white/12 dark:bg-[#1a1c22]/80 dark:hover:bg-[#23262f]/90"
            >
              {infoContent}
            </button>
          ) : (
            <div className="flex min-w-0 items-center gap-2.5 rounded-full border border-border/50 bg-background/75 py-1 pr-4 pl-1.5 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/80">
              {infoContent}
            </div>
          )}
        </div>

        {Boolean(onToggleSearch) || canOpenMembers ? (
          <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-full border border-border/50 bg-background/75 p-1 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/80">
            {canOpenMembers ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 rounded-full hover:bg-foreground/10 dark:hover:bg-white/10"
                onClick={onOpenMembers}
                aria-label="Manage group members"
                title="Manage group members"
              >
                <Users className="size-4" />
              </Button>
            ) : null}

            {onToggleSearch ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 rounded-full hover:bg-foreground/10 dark:hover:bg-white/10"
                onClick={onToggleSearch}
                aria-label={
                  isSearchOpen ? "Close message search" : "Search messages"
                }
                aria-pressed={isSearchOpen}
              >
                {isSearchOpen ? (
                  <X className="size-4" />
                ) : (
                  <Search className="size-4" />
                )}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {isSearchOpen && onSearchQueryChange ? (
        <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center gap-2 rounded-full border border-border/50 bg-background/85 px-3.5 py-1.5 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/90">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search in conversation..."
            aria-label="Search messages"
            autoFocus
            className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
