import { StatusBadge, type StatusTone as BadgeTone } from "@welead/ui";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { StatusIcon, type StatusTone } from "../components/StatusIcon";
import { WELEAD_SITE_URL, paths } from "../routes";

const badgeTone: Record<StatusTone, BadgeTone> = {
  success: "success",
  failed: "warning",
  cancelled: "neutral",
};

/** @welead/ui button look for links that leave the page. */
const buttonLink = "wl-btn wl-btn--secondary wl-btn--md";

/**
 * Thank-you, failed and cancelled pages (design: T05, #16). T17 (#28) adds the
 * donation summary, the IBAN alternative and the e-mail notes.
 */
export function ResultPage({ variant }: { variant: StatusTone }) {
  const { t } = useTranslation();
  return (
    <section className="container result" aria-labelledby="result-title">
      <StatusIcon tone={variant} />
      <StatusBadge tone={badgeTone[variant]}>{t(`result.${variant}.badge`)}</StatusBadge>
      <h1 id="result-title" className="result__title">
        {t(`result.${variant}.title`)}
      </h1>
      <p className="result__text">{t(`result.${variant}.text`)}</p>

      <div className="result__actions">
        {variant === "success" && (
          <>
            <a className="text-link" href={WELEAD_SITE_URL}>{t("result.actions.backToSite")}</a>
            <Link className="text-link" to={paths.donation}>{t("result.actions.donateAgain")}</Link>
          </>
        )}
        {variant === "failed" && (
          <Link className={buttonLink} to={paths.donation}>{t("result.actions.tryAgain")}</Link>
        )}
        {variant === "cancelled" && (
          <>
            <Link className={buttonLink} to={paths.donation}>{t("result.actions.backToForm")}</Link>
            <a className="text-link" href={WELEAD_SITE_URL}>{t("result.actions.backToSite")}</a>
          </>
        )}
      </div>
    </section>
  );
}
