import { Button } from "@ui/button";
import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

interface SearchTriggerProps {
  className?: string;
  onOpen: () => void;
}

export function SearchTrigger({ className, onOpen }: SearchTriggerProps) {
  const { t } = useTranslation("search");
  const onOpenRef = useRef(onOpen);

  useEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLocaleLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenRef.current();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <Button
      variant="ghost"
      onClick={onOpen}
      size="icon"
      className={cn("rounded-full", className)}
      title={t("searchPlaceholder")}
      aria-label={t("searchLabel")}
    >
      <Search className="size-4" strokeWidth={1.5} />
    </Button>
  );
}
