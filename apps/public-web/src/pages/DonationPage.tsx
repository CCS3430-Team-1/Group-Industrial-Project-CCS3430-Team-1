import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import type { Locale } from "../api/client";
import mark from "../assets/welead-mark.png";
import { DonationForm, type DonationPrefill } from "../donation/DonationForm";
import { WhyDonate } from "../donation/WhyDonate";
import { usePageContent } from "../donation/usePageContent";

/** Donation page (T16, #27), laid out as in the Figma design (T05, #16). */
export function DonationPage() {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.resolvedLanguage === "el" ? "el" : "en";
  const { state, retry } = usePageContent(locale);
  // "Try payment again" on the failed and cancelled pages hands over the amount and frequency.
  const prefill = (useLocation().state as { prefill?: DonationPrefill } | null)?.prefill;

  return (
    <>
      <section className="quote-banner">
        <figure className="container quote-banner__inner">
          <blockquote className="quote-banner__text">{t("donation.quote.text")}</blockquote>
          <figcaption className="quote-banner__author">{t("donation.quote.author")}</figcaption>
          <img className="brand-mark" src={mark} alt="" width={40} height={40} />
        </figure>
      </section>

      <div className="container donation-layout">
        <section className="donation-intro" aria-labelledby="donation-title">
          <p className="eyebrow">{t("donation.eyebrow")}</p>
          <h1 id="donation-title" className="display">
            {t("donation.title")}
          </h1>
          <WhyDonate state={state} onRetry={retry} />
          <div className="security-note">
            <h2 className="security-note__title">{t("donation.security.title")}</h2>
            <ul>
              <li>{t("donation.security.processing")}</li>
              <li>{t("donation.security.noCardData")}</li>
              <li>{t("donation.security.privacy")}</li>
            </ul>
          </div>
        </section>

        <DonationForm locale={locale} content={state} onRetryContent={retry} prefill={prefill} />
      </div>
    </>
  );
}
