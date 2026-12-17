import type { ChatConversation } from "@yaad/core/types/chat";

import { Button } from "@ui/button";
import { ArrowLeft } from "lucide-react";

import {
  getConversationDisplayTitle,
  getConversationSubtitle,
} from "../chat-helpers";

interface HeaderProps {
  onBack: () => void;
  currentUserId: string;
  conversation: ChatConversation;
}

export function Header({ onBack, currentUserId, conversation }: HeaderProps) {
  return (
    <header className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="md:hidden"
          onClick={onBack}
          aria-label="Back to conversations"
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">
            {getConversationDisplayTitle(conversation, currentUserId)}
          </h2>
          <p className="truncate text-xs text-muted-foreground">
            {getConversationSubtitle(conversation, currentUserId)}
          </p>
        </div>
      </div>
    </header>
  );
}
