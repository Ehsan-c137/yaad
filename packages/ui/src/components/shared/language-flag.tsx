import type { SupportedLanguage } from "@/i18n/languages";

import { cn } from "@/lib/utils";

interface LanguageFlagProps {
  language: SupportedLanguage;
  className?: string;
}

export function LanguageFlag({ language, className }: LanguageFlagProps) {
  const wrapperClass = cn(
    "inline-flex h-3 w-4 shrink-0 overflow-hidden rounded-[2px] border border-border/40",
    className,
  );

  switch (language) {
    case "de":
      return (
        <span aria-hidden="true" className={wrapperClass}>
          <svg viewBox="0 0 16 12" className="size-full">
            <rect width="16" height="4" y="0" fill="#111111" />
            <rect width="16" height="4" y="4" fill="#DD0000" />
            <rect width="16" height="4" y="8" fill="#FFCE00" />
          </svg>
        </span>
      );

    case "fa":
      return (
        <span aria-hidden="true" className={wrapperClass}>
          <svg viewBox="0 0 16 12" className="size-full">
            <rect width="16" height="4" y="0" fill="#239F40" />
            <rect width="16" height="4" y="4" fill="#FFFFFF" />
            <rect width="16" height="4" y="8" fill="#DA0000" />
            <circle cx="8" cy="6" r="1.2" fill="#DA0000" />
          </svg>
        </span>
      );

    case "en":
      return (
        <span aria-hidden="true" className={wrapperClass}>
          <svg viewBox="0 0 16 12" className="size-full">
            <rect width="16" height="12" fill="#FFFFFF" />
            <rect width="16" height="1.7" y="0" fill="#B22234" />
            <rect width="16" height="1.7" y="3.4" fill="#B22234" />
            <rect width="16" height="1.7" y="6.8" fill="#B22234" />
            <rect width="16" height="1.8" y="10.2" fill="#B22234" />
            <rect width="7.2" height="6.8" x="0" y="0" fill="#3C3B6E" />
          </svg>
        </span>
      );
  }
}
