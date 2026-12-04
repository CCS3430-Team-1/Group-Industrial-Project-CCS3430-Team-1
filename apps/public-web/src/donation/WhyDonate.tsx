import { useTranslation } from "react-i18next";
import { WELEAD_ABOUT_URL } from "../routes";
import { ContentError } from "./ContentError";
import type { ContentState } from "./usePageContent";

/** The why-donate text and up to two impact numbers, both edited by WE LEAD in the admin. */
export function WhyDonate({ state, onRetry }: { state: ContentState; onRetry: () => void }) {
  const { t } = useTranslation();

  if (state.status === "loading") {
    return (
      <div className="why-donate" aria-busy="true">
        <span className="wl-sr-only">{t("donation.content.loading")}</span>
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--text skeleton--short" />
        <div className="impact-grid">
          <div className="skeleton skeleton--card" />
          <div className="skeleton skeleton--card" />
        </div>
      </div>
    );
  }

  if (state.status === "error") return <ContentError onRetry={onRetry} />;

  const { whyDonate, impactNumbers } = state.content;
  const paragraphs = whyDonate.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <div className="why-donate">
      {paragraphs.map((paragraph, i) => (
        <p key={i} className="why-donate__text">
          {paragraph}
        </p>
      ))}

      {impactNumbers.length > 0 && (
        <>
          <h2 className="wl-sr-only">{t("donation.content.impactTitle")}</h2>
          <ul className="impact-grid">
            {impactNumbers.map((item) => (
              <li key={`${item.value}-${item.label}`} className="impact-card">
                <span className="impact-card__value">{item.value}</span>
                <span className="impact-card__label">{item.label}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="why-donate__links">
        <span className="why-donate__tagline">{t("donation.content.tagline")}</span>
        <a className="why-donate__more" href={WELEAD_ABOUT_URL}>
          {t("donation.content.learnMore")}
        </a>
      </div>
    </div>
  );
}
