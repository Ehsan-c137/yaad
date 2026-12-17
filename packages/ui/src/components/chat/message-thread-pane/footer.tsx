import { Button } from "@ui/button";
import { Textarea } from "@ui/textarea";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { Send, Smile } from "lucide-react";
import { useState } from "react";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉", "🙏", "👀", "✨"];

interface FooterProps {
  conversationId: string;
  activeConversation: boolean;
  onSendMessage?: (conversationId: string, body: string) => void;
}

export function Footer({
  conversationId,
  activeConversation,
  onSendMessage,
}: FooterProps) {
  const [draft, setDraft] = useState("");
  const [showEmojiBar, setShowEmojiBar] = useState(false);

  const storeSendMessage = useChatStore((s) => s.sendMessage);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !activeConversation) return;

    if (onSendMessage) {
      onSendMessage(conversationId, trimmed);
    } else {
      storeSendMessage(conversationId, trimmed);
    }

    setDraft("");
    setShowEmojiBar(false);
  };

  const handleComposerKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.key === "Enter" && !e.shiftKey && activeConversation) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-10 shrink-0 bg-transparent px-2.5 pt-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]">
      {showEmojiBar ? (
        <div className="pointer-events-auto mb-2 flex items-center gap-1 overflow-x-auto rounded-full border border-border/50 bg-background/70 px-2.5 py-1.5 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/75">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setDraft((prev) => `${prev}${emoji}`)}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-base transition-transform hover:scale-110 hover:bg-muted active:scale-95"
              aria-label={`Insert ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      <div className="pointer-events-auto flex items-end gap-2">
        <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[26px] border border-border/50 bg-transparent px-2 py-1 backdrop-blur-md dark:border-white/12">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setShowEmojiBar((prev) => !prev)}
            aria-label="Toggle emoji picker"
            aria-pressed={showEmojiBar}
            className="size-9 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10"
          >
            <Smile className="size-5" />
          </Button>

          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Write a message..."
            rows={1}
            className="min-h-9 max-h-32 flex-1 resize-none border-0 bg-transparent px-1 py-2 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        </div>

        <Button
          type="button"
          size="icon"
          disabled={!draft.trim()}
          onClick={() => {
            if (activeConversation) {
              handleSend();
            }
          }}
          aria-label="Send message"
          className="size-11 shrink-0 rounded-full bg-[#2b7de9] text-white hover:bg-[#236ccf] disabled:opacity-50 dark:bg-[#3478f6] dark:hover:bg-[#2a6ae0]"
        >
          <Send className="size-4.5" />
        </Button>
      </div>
    </footer>
  );
}
