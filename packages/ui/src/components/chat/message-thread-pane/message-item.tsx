import type { ChatMessage } from "@yaad/core/types/chat";
import type { ReactNode } from "react";

import { Check, CheckCheck, FileText, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";

import {
  extractFirstUrl,
  formatEmailName,
  formatMessageTime,
  getAvatarColorClass,
  getInitials,
  getLinkPreviewMetadata,
} from "../chat-helpers";

interface MessageItemProps {
  msg: ChatMessage;
  isMine: boolean;
  isRead: boolean;
  showSenderLabel: boolean;
  showAvatar?: boolean;
  isGroupTail?: boolean;
  onRetry: () => void;
}

function renderRichBody(body: string, isMine: boolean): ReactNode {
  const tokenRegex = /(https?:\/\/[^\s"')<>]+|#\w+)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(body);

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(body.slice(lastIndex, match.index));
    }

    const [token] = match;

    if (token.startsWith("http://") || token.startsWith("https://")) {
      parts.push(
        <a
          key={`${match.index}-${token}`}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "break-all underline underline-offset-2",
            isMine
              ? "text-white decoration-white/70 hover:decoration-white"
              : "text-sky-600 decoration-sky-500/50 hover:text-sky-500 dark:text-sky-400",
          )}
        >
          {token}
        </a>,
      );
    } else {
      parts.push(
        <span
          key={`${match.index}-${token}`}
          className={cn(
            "font-medium",
            isMine ? "text-sky-100" : "text-sky-600 dark:text-sky-400",
          )}
        >
          {token}
        </span>,
      );
    }

    const { lastIndex: nextLastIndex } = tokenRegex;
    lastIndex = nextLastIndex;
    match = tokenRegex.exec(body);
  }

  if (lastIndex < body.length) {
    parts.push(body.slice(lastIndex));
  }

  return parts;
}

export function MessageItem({
  msg,
  isMine,
  showSenderLabel,
  showAvatar = false,
  isGroupTail = true,
  isRead,
  onRetry,
}: MessageItemProps) {
  const senderName = msg.senderEmail
    ? formatEmailName(msg.senderEmail)
    : msg.senderId;
  const firstUrl = extractFirstUrl(msg.body);
  const linkPreview = firstUrl ? getLinkPreviewMetadata(firstUrl) : null;

  return (
    <div
      key={msg.clientMessageId || msg.id}
      className={cn(
        "flex items-end gap-2",
        isMine ? "justify-end" : "justify-start",
      )}
    >
      {!isMine && showAvatar ? (
        isGroupTail ? (
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white",
              getAvatarColorClass(msg.senderId),
            )}
            aria-hidden="true"
          >
            {getInitials(senderName)}
          </span>
        ) : (
          <span className="w-7 shrink-0" aria-hidden="true" />
        )
      ) : null}

      <div
        className={cn(
          "relative max-w-[82%] px-3.5 py-2 text-[14px] leading-relaxed sm:max-w-[72%]",
          isMine
            ? cn(
                "bg-[#2b7de9] text-white dark:bg-[#3478f6]",
                isGroupTail
                  ? "rounded-2xl rounded-br-sm"
                  : "rounded-2xl rounded-r-md",
              )
            : cn(
                "border border-border/50 bg-background/95 text-foreground dark:border-white/8 dark:bg-[#1c1f26]/95",
                isGroupTail
                  ? "rounded-2xl rounded-bl-sm"
                  : "rounded-2xl rounded-l-md",
              ),
          msg.status === "sending" && "opacity-80",
          msg.status === "failed" &&
            "border border-destructive bg-destructive/15 text-destructive dark:bg-destructive/20 dark:text-red-200",
        )}
      >
        {showSenderLabel ? (
          <div className="mb-0.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
            {senderName}
          </div>
        ) : null}

        <div className="whitespace-pre-wrap break-words">
          {renderRichBody(msg.body, isMine && msg.status !== "failed")}

          {linkPreview ? (
            <a
              href={linkPreview.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "mt-2 flex items-start justify-between gap-2.5 rounded-xl border-l-[3px] px-2.5 py-2 text-left no-underline transition-colors",
                isMine
                  ? "border-white/80 bg-black/15 text-white hover:bg-black/20"
                  : "border-sky-500 bg-muted/60 text-foreground hover:bg-muted dark:bg-white/6 dark:hover:bg-white/10",
              )}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-xs font-semibold",
                    isMine ? "text-white" : "text-sky-600 dark:text-sky-400",
                  )}
                >
                  {linkPreview.siteName}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs font-medium leading-snug">
                  {linkPreview.title}
                </p>
                <p
                  className={cn(
                    "mt-0.5 line-clamp-2 text-[11px] leading-snug",
                    isMine ? "text-white/80" : "text-muted-foreground",
                  )}
                >
                  {linkPreview.description}
                </p>
              </div>
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-lg",
                  isMine
                    ? "bg-white/20 text-white"
                    : "bg-sky-500/15 text-sky-500",
                )}
                aria-hidden="true"
              >
                <FileText className="size-5" />
              </span>
            </a>
          ) : null}

          <span
            className={cn(
              "float-right mt-1.5 ml-2.5 inline-flex items-center gap-1 text-[10px] leading-none select-none",
              isMine && msg.status !== "failed"
                ? "text-white/75"
                : "text-muted-foreground",
            )}
          >
            <span>{formatMessageTime(msg.createdAt)}</span>
            {isMine ? (
              msg.status === "failed" ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-0.5 font-medium text-destructive hover:underline dark:text-red-300"
                >
                  <RotateCcw className="size-2.5" />
                  Retry
                </button>
              ) : msg.status === "sending" ? (
                <span>Sending...</span>
              ) : isRead ? (
                <CheckCheck className="size-3.5 text-white" aria-label="Read" />
              ) : (
                <Check className="size-3.5" aria-label="Sent" />
              )
            ) : null}
          </span>
        </div>
      </div>
    </div>
  );
}
