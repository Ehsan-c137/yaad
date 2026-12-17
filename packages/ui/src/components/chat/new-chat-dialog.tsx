import type { ChatContact } from "@yaad/core/types/chat";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Checkbox } from "@ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Input } from "@ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/tabs";
import { chatService } from "@yaad/core/services/chat-service";
import { useChatStore } from "@yaad/core/store/use-chat-store";
import { useWorkspaceStore } from "@yaad/core/store/use-workspace-store";
import { Hash, Loader2, Search, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export interface NewChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewChatDialog({ open, onOpenChange }: NewChatDialogProps) {
  const startDirectConversation = useChatStore(
    (s) => s.startDirectConversation,
  );
  const createConversation = useChatStore((s) => s.createConversation);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const activeWorkspaceName = useWorkspaceStore((s) => {
    if (!s.activeWorkspaceId) return undefined;
    const entry = Object.entries(s.workspaces).find(
      ([id]) => id === s.activeWorkspaceId,
    );
    return entry?.[1].name;
  });

  const [tab, setTab] = useState<"channel" | "direct">("direct");
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [channelTitle, setChannelTitle] = useState("");
  const [bindWorkspace, setBindWorkspace] = useState(
    Boolean(activeWorkspaceId),
  );
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(() => {
      void chatService
        .getContacts(query)
        .then((res) => {
          if (!cancelled) {
            setContacts(res);
            setIsSearching(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsSearching(false);
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setChannelTitle("");
      setSelectedMemberIds([]);
    }

    onOpenChange(nextOpen);
  };

  const handleStartDirect = async (contact: ChatContact) => {
    setIsSubmitting(true);

    try {
      await startDirectConversation(contact.userId);
      handleOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to start conversation",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleMember = (userId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleCreateChannel = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const title = channelTitle.trim();
    if (!title) return;

    const isWorkspaceChannel = Boolean(bindWorkspace && activeWorkspaceId);

    if (!isWorkspaceChannel && selectedMemberIds.length === 0) {
      toast.error("Select at least one member for a group chat");
      return;
    }

    setIsSubmitting(true);

    try {
      await createConversation({
        type: isWorkspaceChannel ? "workspace" : "group",
        title,
        ...(isWorkspaceChannel && activeWorkspaceId
          ? { workspaceId: activeWorkspaceId }
          : {}),
        memberIds: selectedMemberIds,
      });
      handleOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create channel",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col gap-4 overflow-hidden rounded-4xl p-5">
        <DialogHeader>
          <DialogTitle>New Conversation</DialogTitle>
          <DialogDescription>
            Message workspace collaborators or search any signed-up user by
            email.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "channel" | "direct")}
          className="flex min-h-0 w-full flex-1 flex-col gap-3"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="direct">
              <UserPlus className="mr-1.5 size-3.5" />
              Direct Message
            </TabsTrigger>
            <TabsTrigger value="channel">
              <Users className="mr-1.5 size-3.5" />
              Group / Channel
            </TabsTrigger>
          </TabsList>

          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search collaborators or enter email (3+ chars)..."
              className="pl-8"
            />
          </div>

          <TabsContent value="direct" className="min-h-0">
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {isSearching ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Searching users...
                </div>
              ) : contacts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {query.trim().length < 3
                    ? "No workspace collaborators found. Type at least 3 characters of an email to search all users."
                    : "No matching signed-up users found."}
                </p>
              ) : (
                contacts.map((contact) => (
                  <button
                    key={contact.userId}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleStartDirect(contact)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {contact.displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {contact.email}
                      </p>
                    </div>
                    {contact.isCollaborator ? (
                      <Badge variant="secondary" className="ml-2 shrink-0">
                        {contact.workspaceNames[0] ?? "Collaborator"}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="ml-2 shrink-0">
                        User
                      </Badge>
                    )}
                  </button>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="channel" className="min-h-0">
            <form
              onSubmit={(e) => void handleCreateChannel(e)}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="chat-channel-title"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Channel / Group Name
                </label>
                <div className="relative">
                  <Hash className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="chat-channel-title"
                    value={channelTitle}
                    onChange={(e) => setChannelTitle(e.target.value)}
                    placeholder="e.g. design-sync"
                    className="pl-8"
                    required
                  />
                </div>
              </div>

              {activeWorkspaceId ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs">
                  <Checkbox
                    checked={bindWorkspace}
                    onCheckedChange={(checked) => setBindWorkspace(checked)}
                  />
                  <span>
                    Link to workspace{" "}
                    <strong>{activeWorkspaceName ?? activeWorkspaceId}</strong>
                    {" (leave members unchecked to include all members)"}
                  </span>
                </label>
              ) : null}

              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {contacts.map((contact) => {
                  const checked = selectedMemberIds.includes(contact.userId);
                  return (
                    <label
                      key={contact.userId}
                      className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-muted"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleMember(contact.userId)}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {contact.displayName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {contact.email}
                          </p>
                        </div>
                      </div>
                      {contact.isCollaborator ? (
                        <Badge variant="secondary" className="ml-2 shrink-0">
                          Collaborator
                        </Badge>
                      ) : null}
                    </label>
                  );
                })}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !channelTitle.trim()}
                >
                  {isSubmitting ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : null}
                  Create
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
