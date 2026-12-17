import { useUserStore } from "@yaad/core/store/use-user-store";
import { useTranslation } from "react-i18next";

import { useCollabContext } from "@/context/use-collab";
import { cn } from "@/lib/utils";

interface CollabPresenceProps {
  compact?: boolean;
}

export function CollabPresence({ compact = false }: CollabPresenceProps = {}) {
  const { t } = useTranslation();
  const { status, peers } = useCollabContext();
  const token = useUserStore((s) => s.token);

  if (!token) {
    return null;
  }

  // Avoid showing a redundant "Offline (User)" pill when working solo offline;
  // SyncStatusIndicator already communicates offline / pending sync state.
  if (status !== "connected" && peers.length === 0) {
    return null;
  }

  const statusColor =
    status === "connected"
      ? "bg-emerald-500"
      : status === "connecting"
        ? "bg-amber-500 animate-pulse"
        : "bg-zinc-400";

  const statusText =
    status === "connected"
      ? t("live")
      : status === "connecting"
        ? t("connecting")
        : t("offline");

  return (
    <div className="flex items-center gap-1.5">
      {!compact && status === "connected" && (
        <div
          className="flex items-center gap-1.5 rounded-full border border-border/50 bg-muted/30 px-2.5 py-1 text-xs font-medium text-muted-foreground select-none"
          title={t("collabConnected")}
        >
          <span className={cn("h-2 w-2 rounded-full", statusColor)} />
          <span>{statusText}</span>
        </div>
      )}

      {compact && status === "connected" && peers.length === 0 && (
        <span
          className={cn("mx-1 h-2 w-2 rounded-full", statusColor)}
          title={t("collabConnected")}
          aria-label={t("collabConnected")}
        />
      )}

      {/* Collaborator Avatars */}
      {peers.map((peer) => (
        <div
          key={peer.id}
          className={cn(
            "flex items-center justify-center rounded-full font-bold text-white shadow-sm ring-2 ring-background",
            compact ? "size-5 text-[10px]" : "size-6 text-[11px]",
          )}
          style={{ backgroundColor: peer.color }}
          title={t("userIsEditing", { name: peer.name })}
        >
          {peer.name.charAt(0).toUpperCase()}
        </div>
      ))}
    </div>
  );
}
