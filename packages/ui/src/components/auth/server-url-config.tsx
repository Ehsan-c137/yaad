"use client";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import {
  getConfiguredServerUrl,
  getDefaultApiBaseUrl,
  isTauriEnvironment,
  setConfiguredServerUrl,
} from "@yaad/core/constants/endpoints";
import { Check, RotateCcw, Server } from "lucide-react";
import { useState } from "react";

export function ServerUrlConfig() {
  const [isOpen, setIsOpen] = useState(() => isTauriEnvironment());
  const [configuredUrl, setConfiguredUrl] = useState<string | null>(() =>
    getConfiguredServerUrl(),
  );
  const [draft, setDraft] = useState<string>(
    () => getConfiguredServerUrl() ?? getDefaultApiBaseUrl(),
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const activeUrl = configuredUrl ?? getDefaultApiBaseUrl();

  const handleSave = () => {
    setError(null);
    setSaved(false);

    try {
      const normalized = setConfiguredServerUrl(draft);
      setConfiguredUrl(normalized);
      setDraft(normalized ?? getDefaultApiBaseUrl());
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid server URL");
    }
  };

  const handleReset = () => {
    setError(null);
    setSaved(false);
    setConfiguredServerUrl(null);
    setConfiguredUrl(null);
    setDraft(getDefaultApiBaseUrl());
  };

  if (!isOpen) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/30 px-2.5 py-1.5 text-[11px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <Server className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{activeUrl}</span>
        </span>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="ms-2 shrink-0 font-medium text-primary hover:underline"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/30 p-2.5">
      <div className="flex items-center justify-between text-[11px] font-medium text-foreground">
        <label
          htmlFor="auth-server-url"
          className="flex items-center gap-1.5 text-muted-foreground"
        >
          <Server className="h-3.5 w-3.5" />
          <span>Sync Server URL</span>
        </label>
        {!isTauriEnvironment() && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="text-[11px] text-muted-foreground hover:text-foreground"
          >
            Hide
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <Input
          id="auth-server-url"
          type="url"
          placeholder="https://notes.example.com"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
            setSaved(false);
          }}
          className="h-8 rounded-md text-xs"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleSave}
          className="h-8 shrink-0 px-2.5 text-xs"
        >
          {saved ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : "Save"}
        </Button>
        {configuredUrl && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            title="Reset to default server URL"
            aria-label="Reset server URL"
            className="h-8 w-8 shrink-0 p-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
