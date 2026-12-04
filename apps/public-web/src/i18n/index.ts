import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import el from "./locales/el.json";
import en from "./locales/en.json";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_PARAM,
  LANGUAGE_STORAGE_KEY,
  LANGUAGES,
  type Language,
  isComplete,
  pickLanguage,
} from "./languages";

const translations: Record<Language, object> = { en, el };

/** Languages the donor can use: English plus every fully translated language. */
export const availableLanguages: Language[] = LANGUAGES.filter(
  (lang) => lang === DEFAULT_LANGUAGE || isComplete(en, translations[lang] as typeof en),
);

function savedLanguage(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null; // storage blocked (private mode, cookie settings)
  }
}

/** Switches language and remembers the choice for the next visit. */
export function changeLanguage(lang: Language): Promise<unknown> {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Not remembered, but the switch still works for this visit.
  }
  return i18n.changeLanguage(lang);
}

function applyToDocument(lang: string) {
  document.documentElement.lang = lang;
  document.title = i18n.t("meta.title");
}

const initialLanguage = pickLanguage(
  [
    new URLSearchParams(window.location.search).get(LANGUAGE_PARAM),
    savedLanguage(),
    ...window.navigator.languages,
  ],
  availableLanguages,
);

i18n.on("languageChanged", applyToDocument);

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(
    availableLanguages.map((lang) => [lang, { translation: translations[lang] }]),
  ),
  lng: initialLanguage,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: availableLanguages,
  // Resources are bundled, so start synchronously: no flash of missing text.
  initAsync: false,
  // React already escapes output.
  interpolation: { escapeValue: false },
});

applyToDocument(i18n.language);

export default i18n;
