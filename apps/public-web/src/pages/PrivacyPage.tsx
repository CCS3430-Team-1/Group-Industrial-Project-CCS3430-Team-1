import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { WELEAD_CONTACT_EMAIL, paths } from "../routes";

/** Change this together with the texts. The facts come from docs/privacy.md. */
const LAST_UPDATED = "2026-12-26";

const AUTHORITY_URL = "https://www.dpa.gr";

/** Keys under `privacy` in the translations, in the order they are shown. */
const STORED = ["details", "donations", "newsletter"] as const;
const ACCESS = ["team", "viva", "services"] as const;
const KEPT = ["unpaid", "paid", "newsletter"] as const;
const RIGHTS = ["copy", "correction", "deletion", "newsletter", "limit"] as const;

function formatDay(day: string, language: string): string {
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : language, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(day));
}

/** What happens with a donor's data (#68). Linked from the donation form and the footer. */
export function PrivacyPage() {
  const { t, i18n } = useTranslation();

  useEffect(() => {
    document.title = t("privacy.metaTitle");
    return () => {
      document.title = t("meta.title");
    };
  }, [t]);

  return (
    <article className="container privacy">
      <header className="privacy__intro">
        <h1 className="display">{t("privacy.title")}</h1>
        <p className="privacy__updated">
          {t("privacy.updated", { date: formatDay(LAST_UPDATED, i18n.resolvedLanguage ?? "en") })}
        </p>
        <p>{t("privacy.intro")}</p>
      </header>

      <section className="privacy__section">
        <h2>{t("privacy.contact.title")}</h2>
        <p>{t("privacy.contact.text")}</p>
        <a className="text-link" href={`mailto:${WELEAD_CONTACT_EMAIL}`}>{WELEAD_CONTACT_EMAIL}</a>
      </section>

      <section className="privacy__section">
        <h2>{t("privacy.data.title")}</h2>
        <dl className="privacy__list">
          {STORED.map((item) => (
            <div key={item}>
              <dt>{t(`privacy.data.${item}.label`)}</dt>
              <dd>{t(`privacy.data.${item}.text`)}</dd>
            </div>
          ))}
        </dl>
        <p>{t("privacy.data.required")}</p>
        <p>{t("privacy.data.card")}</p>
        <p>{t("privacy.data.cookies")}</p>
      </section>

      <section className="privacy__section">
        <h2>{t("privacy.access.title")}</h2>
        <ul>
          {ACCESS.map((item) => (
            <li key={item}>{t(`privacy.access.${item}`)}</li>
          ))}
        </ul>
        <p>{t("privacy.access.public")}</p>
      </section>

      <section className="privacy__section">
        <h2>{t("privacy.retention.title")}</h2>
        <dl className="privacy__list">
          {KEPT.map((item) => (
            <div key={item}>
              <dt>{t(`privacy.retention.${item}.label`)}</dt>
              <dd>{t(`privacy.retention.${item}.text`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="privacy__section">
        <h2>{t("privacy.rights.title")}</h2>
        <ul>
          {RIGHTS.map((item) => (
            <li key={item}>{t(`privacy.rights.${item}`)}</li>
          ))}
        </ul>
        <p>{t("privacy.rights.how", { email: WELEAD_CONTACT_EMAIL })}</p>
        <p>{t("privacy.rights.monthly")}</p>
        <p>{t("privacy.rights.complaint")}</p>
        <a className="text-link" href={AUTHORITY_URL}>{t("privacy.rights.authority")}</a>
      </section>

      <Link className="text-link" to={paths.donation}>{t("result.actions.backToForm")}</Link>
    </article>
  );
}
