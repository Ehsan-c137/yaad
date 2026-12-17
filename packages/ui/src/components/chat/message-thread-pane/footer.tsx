import { Button } from "@ui/button";
import { Textarea } from "@ui/textarea";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { Send } from "lucide-react";
import { useState } from "react";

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
    <footer className="shrink-0 border-t border-border/70 bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
      <div className="flex items-end gap-2">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleComposerKeyDown}
          placeholder="Write a message... (Enter to send, Shift+Enter for new line)"
          rows={1}
          className="min-h-10 max-h-32 resize-none"
        />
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
        >
          <Send className="size-4" />
        </Button>
      </div>
    </footer>
  );
}
