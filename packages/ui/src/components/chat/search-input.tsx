import { Input } from "@ui/input";
import { Search } from "lucide-react";

export function SearchInput({
  filterText,
  onFilterChange,
}: {
  filterText: string;
  onFilterChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={filterText}
        onChange={(e) => onFilterChange(e.target.value)}
        placeholder="Filter conversations..."
        aria-label="Filter conversations"
        className="h-8 pl-8 text-xs"
      />
    </div>
  );
}
