import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { usePageTitle } from "../i18n/usePageTitle";

export function NotFoundPage() {
  const { t } = useTranslation();
  usePageTitle(t("notFound.title"));
  return (
    <section className="container result" aria-labelledby="result-title">
      <h1 id="result-title" className="result__title">{t("notFound.title")}</h1>
      <p className="result__text">{t("notFound.text")}</p>
      <div className="result__actions">
        <Link className="wl-btn wl-btn--secondary wl-btn--md" to="/donation">{t("notFound.action")}</Link>
      </div>
    </section>
  );
}
