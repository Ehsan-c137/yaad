import type { ChatMessage } from "@yaad/core/types/chat";

import { Check, CheckCheck, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";

import { formatEmailName, formatMessageTime } from "../chat-helpers";

interface MessageItemProps {
  msg: ChatMessage;
  isMine: boolean;
  isRead: boolean;
  showSenderLabel: boolean;
  onRetry: () => void;
}

export function MessageItem({
  msg,
  isMine,
  showSenderLabel,
  isRead,
  onRetry,
}: MessageItemProps) {
  return (
    <div
      key={msg.clientMessageId || msg.id}
      className={cn("flex flex-col", isMine ? "items-end" : "items-start")}
    >
      {showSenderLabel ? (
        <span className="mb-1 px-1 text-[11px] font-medium text-muted-foreground">
          {msg.senderEmail ? formatEmailName(msg.senderEmail) : msg.senderId}
        </span>
      ) : null}

      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words",
          isMine
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground",
          msg.status === "sending" && "opacity-75",
          msg.status === "failed" &&
            "border border-destructive bg-destructive/15 text-destructive",
        )}
      >
        {msg.body}
      </div>

      <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-muted-foreground">
        <span>{formatMessageTime(msg.createdAt)}</span>
        {isMine ? (
          msg.status === "failed" ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-0.5 font-medium text-destructive hover:underline"
            >
              <RotateCcw className="size-2.5" />
              Retry
            </button>
          ) : msg.status === "sending" ? (
            <span>Sending...</span>
          ) : isRead ? (
            <CheckCheck className="size-3 text-primary" aria-label="Read" />
          ) : (
            <Check className="size-3" aria-label="Sent" />
          )
        ) : null}
      </div>
    </div>
  );
}
