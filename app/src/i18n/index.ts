/**
 * i18n setup (react-i18next).
 *
 * Scaffolding for the v2 shell: provider config, browser language detection,
 * and LAZY, code-split namespaces. Only the NEW shell screens are translated
 * this pass — existing screens are untouched and never load a namespace.
 *
 * Lazy namespaces: locale JSON is loaded on demand through a tiny custom
 * i18next backend backed by Vite's `import.meta.glob`. Each `locales/<lng>/<ns>.json`
 * becomes its own async chunk, fetched only when that language+namespace is first
 * needed. `en` is the fallback.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

export const SUPPORTED_LANGUAGES = ["en", "fr", "es", "pt"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * Each language labelled in its OWN tongue, so a picker reads natively
 * regardless of the active UI language (used by the Profile/Settings language
 * switcher and the first-run language prompt).
 */
export const LANGUAGE_AUTONYMS: Record<SupportedLanguage, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  pt: "Português",
};

export const SHELL_NS = "shell";
export const LEARN_NS = "learn";
export const PLAY_NS = "play";
export const SCREENS_NS = "screens";

// Lazy module map — loaders are NOT eager, so each locale file is a separate
// chunk pulled in only when its (language, namespace) pair is requested.
const localeModules = import.meta.glob("./locales/*/*.json") as Record<
  string,
  () => Promise<{ default: Record<string, unknown> }>
>;

const lazyBackend = {
  type: "backend" as const,
  init() {},
  read(
    language: string,
    namespace: string,
    callback: (err: unknown, data: Record<string, unknown> | null) => void,
  ) {
    const key = `./locales/${language}/${namespace}.json`;
    const loader = localeModules[key];
    if (!loader) {
      // Unknown (language, namespace) — let i18next fall back to `en`.
      callback(null, {});
      return;
    }
    loader()
      .then((mod) => callback(null, mod.default))
      .catch((err) => callback(err, null));
  },
};

void i18n
  .use(lazyBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "en",
    supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
    nonExplicitSupportedLngs: true, // map `fr-FR` -> `fr`
    ns: [SHELL_NS, LEARN_NS, PLAY_NS, SCREENS_NS],
    defaultNS: SHELL_NS,
    load: "languageOnly",
    detection: {
      order: ["querystring", "localStorage", "navigator", "htmlTag"],
      lookupQuerystring: "lng",
      caches: ["localStorage"],
    },
    interpolation: { escapeValue: false }, // React already escapes
    react: { useSuspense: true },
    // Dev-only: surface any key referenced in code but missing from the active
    // namespace (e.g. a screen calling t("play.x") with no matching locale key),
    // which silent English fallback would otherwise hide during QA.
    saveMissing: import.meta.env.DEV,
    missingKeyHandler: import.meta.env.DEV
      ? (lngs, ns, key) =>
          console.warn(`[i18n] missing key ${ns}:${key} (${lngs.join(", ")})`)
      : undefined,
  });

/** Our Portuguese is Brazil's: the page says so to screen readers and translators. */
export const HTML_LANG: Partial<Record<string, string>> = { pt: "pt-BR" };

/**
 * Keep `<html lang>` in step with the UI language, so screen readers, browser
 * translation and hyphenation know what they are reading (it was hardcoded
 * "en"). Static SEO pages carry their own server-set lang next
 * to the #seo block, so they are left alone.
 */
function syncHtmlLang(lng?: string) {
  if (typeof document === "undefined" || !lng) return;
  if (document.getElementById("seo")) return;
  const lang = lng.split("-")[0];
  document.documentElement.lang = HTML_LANG[lang] ?? lang;
}
i18n.on("languageChanged", syncHtmlLang);
i18n.on("initialized", () => syncHtmlLang(i18n.resolvedLanguage ?? i18n.language));

export default i18n;
