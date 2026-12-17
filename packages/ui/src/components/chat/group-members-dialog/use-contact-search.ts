import type { ChatContact } from "@yaad/core/types/chat";

import { chatService } from "@yaad/core/services/chat-service";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useDebounce } from "@/hooks/use-debounce";

import { filterMockContacts } from "./helpers";

const SEARCH_DEBOUNCE_MS = 220;

interface UseContactSearchOptions {
  enabled: boolean;
  isMockConversation: boolean;
  participantIds: Set<string>;
}

interface RemoteSearchState {
  query: string;
  contacts: ChatContact[];
}

const EMPTY_REMOTE_STATE: RemoteSearchState = {
  query: "",
  contacts: [],
};

/**
 * Debounced contact lookup for adding group/channel members, with synchronous
 * mock filtering for dev-preview conversations.
 */
export function useContactSearch({
  enabled,
  isMockConversation,
  participantIds,
}: UseContactSearchOptions) {
  const [query, setQuery] = useState("");
  const [remoteState, setRemoteState] =
    useState<RemoteSearchState>(EMPTY_REMOTE_STATE);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebounce(trimmedQuery, SEARCH_DEBOUNCE_MS);
  const shouldSearchRemote =
    enabled && !isMockConversation && debouncedQuery.length > 0;

  useEffect(() => {
    if (!shouldSearchRemote) return;

    let cancelled = false;
    void chatService
      .getContacts(debouncedQuery)
      .then((res) => {
        if (!cancelled) {
          setRemoteState({ query: debouncedQuery, contacts: res });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRemoteState({ query: debouncedQuery, contacts: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shouldSearchRemote, debouncedQuery]);

  const resetSearch = useCallback(() => {
    setQuery("");
    setRemoteState(EMPTY_REMOTE_STATE);
  }, []);

  const isSearching =
    enabled &&
    !isMockConversation &&
    trimmedQuery.length > 0 &&
    remoteState.query !== trimmedQuery;

  const contacts = useMemo(() => {
    if (!enabled || !trimmedQuery) return [];
    if (isMockConversation) {
      return filterMockContacts(trimmedQuery, participantIds);
    }
    if (remoteState.query !== trimmedQuery) return [];
    return remoteState.contacts.filter((c) => !participantIds.has(c.userId));
  }, [enabled, trimmedQuery, isMockConversation, participantIds, remoteState]);

  return {
    query,
    contacts,
    isSearching,
    setQuery,
    resetSearch,
  };
}
