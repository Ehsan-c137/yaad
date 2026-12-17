import { Input } from "@ui/input";
import { Search, X } from "lucide-react";

export function SearchInput({
  filterText,
  onFilterChange,
}: {
  filterText: string;
  onFilterChange: (value: string) => void;
}) {
  return (
    <div className="relative flex items-center rounded-full border border-border/50 bg-background/75 backdrop-blur-xl dark:border-white/12 dark:bg-[#1a1c22]/80">
      <Search className="pointer-events-none absolute left-3.5 size-3.5 text-muted-foreground" />
      <Input
        value={filterText}
        onChange={(e) => onFilterChange(e.target.value)}
        placeholder="Filter conversations..."
        aria-label="Filter conversations"
        className="h-9 rounded-full border-0 bg-transparent pr-8 pl-9 text-xs shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      {filterText ? (
        <button
          type="button"
          onClick={() => onFilterChange("")}
          aria-label="Clear filter"
          className="absolute right-2.5 flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10"
        >
          <X className="size-3" />
        </button>
      ) : null}
    </div>
  );
}
