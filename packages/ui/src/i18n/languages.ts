export type SupportedLanguage = "de" | "en" | "fa";

export const LANGUAGE_OPTIONS: readonly {
  label: string;
  value: SupportedLanguage;
}[] = [
  { value: "en", label: "English" },
  { value: "fa", label: "فارسی" },
  { value: "de", label: "Deutsch" },
] as const;

/** Resolves an i18next language tag (e.g. "de-DE") to a supported locale code. */
export function resolveSupportedLanguage(lng?: string): SupportedLanguage {
  if (!lng) return "en";
  const base = lng.split("-")[0].toLowerCase();
  if (base === "fa") return "fa";
  if (base === "de") return "de";
  return "en";
}

/** Maps the active UI language to an Intl formatting locale. */
export function resolveDateLocale(lng?: string): string {
  switch (resolveSupportedLanguage(lng)) {
    case "fa":
      return "fa-IR";

    case "de":
      return "de-DE";

    case "en":
      return "en-US";
  }
}
