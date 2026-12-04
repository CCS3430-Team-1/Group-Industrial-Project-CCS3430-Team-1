import { useTranslation } from "react-i18next";
import { availableLanguages, changeLanguage } from "../i18n";

/** Shown only when more than one language is fully translated (Greek: T26, #37). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  if (availableLanguages.length < 2) return null;
  return (
    <div className="language-switcher" role="group" aria-label={t("language.label")}>
      {availableLanguages.map((lang) => (
        <button
          key={lang}
          type="button"
          lang={lang}
          className="language-switcher__option"
          aria-pressed={i18n.language === lang}
          onClick={() => void changeLanguage(lang)}
        >
          {t(`language.${lang}`)}
        </button>
      ))}
    </div>
  );
}
