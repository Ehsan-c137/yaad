/* eslint-disable perfectionist/sort-imports */
"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { styles } from "@/lib/design-token";
import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LanguageFlag } from "@/components/shared/language-flag";
import { LANGUAGE_OPTIONS, resolveSupportedLanguage } from "@/i18n/languages";
import { cn } from "@/lib/utils";

import { SettingsRow } from "../settings-row";

export function LanguageSection() {
  const { t, i18n } = useTranslation("settings");
  const currentLanguage = resolveSupportedLanguage(i18n.resolvedLanguage);

  return (
    <>
      <p className={cn(styles.sectionLabel, "px-5 pt-3 pb-1")}>
        {t("language")}
      </p>

      <SettingsRow
        icon={<Globe className="size-3.5" strokeWidth={1.5} />}
        title={t("languageLabel")}
        subtitle={t("languageSubtitle")}
        control={
          <Select
            value={currentLanguage}
            onValueChange={(val) => {
              if (val) {
                void i18n.changeLanguage(val);
              }
            }}
            items={LANGUAGE_OPTIONS}
          >
            <SelectTrigger
              size="sm"
              aria-label={t("languageLabel")}
              className="min-w-28 rounded-sm text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" alignItemWithTrigger={false}>
              {LANGUAGE_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className="text-xs"
                >
                  <span className="flex items-center gap-2">
                    <LanguageFlag language={opt.value} />
                    <span>{opt.label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </>
  );
}
