import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import deCommon from "./locales/de/common.json";
import deEditor from "./locales/de/editor.json";
import deLanding from "./locales/de/landing.json";
import deMarkdown from "./locales/de/markdown.json";
import deSearch from "./locales/de/search.json";
import deSettings from "./locales/de/settings.json";
import deSidebar from "./locales/de/sidebar.json";
import enCommon from "./locales/en/common.json";
import enEditor from "./locales/en/editor.json";
import enLanding from "./locales/en/landing.json";
import enMarkdown from "./locales/en/markdown.json";
import enSearch from "./locales/en/search.json";
import enSettings from "./locales/en/settings.json";
import enSidebar from "./locales/en/sidebar.json";
import faCommon from "./locales/fa/common.json";
import faEditor from "./locales/fa/editor.json";
import faLanding from "./locales/fa/landing.json";
import faMarkdown from "./locales/fa/markdown.json";
import faSearch from "./locales/fa/search.json";
import faSettings from "./locales/fa/settings.json";
import faSidebar from "./locales/fa/sidebar.json";

/** Languages whose script is right-to-left. */
const RTL_LANGUAGES = new Set(["ar", "fa", "he", "ur"]);

function applyDirection(lng: string) {
  if (typeof document === "undefined") return;
  const baseLng = lng ? lng.split("-")[0].toLowerCase() : "en";
  const isRtl = RTL_LANGUAGES.has(baseLng);
  const targetDir = isRtl ? "rtl" : "ltr";
  const targetLang = lng || "en";

  if (document.documentElement.lang !== targetLang) {
    document.documentElement.lang = targetLang;
  }
  if (document.documentElement.dir !== targetDir) {
    document.documentElement.dir = targetDir;
  }
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        editor: enEditor,
        landing: enLanding,
        markdown: enMarkdown,
        settings: enSettings,
        sidebar: enSidebar,
        search: enSearch,
      },
      fa: {
        common: faCommon,
        editor: faEditor,
        landing: faLanding,
        markdown: faMarkdown,
        settings: faSettings,
        sidebar: faSidebar,
        search: faSearch,
      },
      de: {
        common: deCommon,
        editor: deEditor,
        landing: deLanding,
        markdown: deMarkdown,
        settings: deSettings,
        sidebar: deSidebar,
        search: deSearch,
      },
    },
    fallbackLng: "en",
    defaultNS: "common",
    ns: [
      "common",
      "editor",
      "settings",
      "sidebar",
      "search",
      "landing",
      "markdown",
    ],
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "locale",
      caches: ["localStorage"],
    },
  });

// Apply direction on init and on every language change.
applyDirection(i18n.language);
i18n.on("languageChanged", applyDirection);

export default i18n;
