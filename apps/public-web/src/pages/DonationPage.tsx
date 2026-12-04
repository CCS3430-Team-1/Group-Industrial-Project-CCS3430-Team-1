import { StatusBadge } from "@welead/ui";
import { useTranslation } from "react-i18next";
import mark from "../assets/welead-mark.png";

/**
 * Donation page frame from the Figma design (T05, #16). The why-donate text,
 * impact numbers, IBAN and the form itself come in T16 (#27).
 */
export function DonationPage() {
  const { t } = useTranslation();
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
          <div className="security-note">
            <h2 className="security-note__title">{t("donation.security.title")}</h2>
            <ul>
              <li>{t("donation.security.processing")}</li>
              <li>{t("donation.security.noCardData")}</li>
              <li>{t("donation.security.privacy")}</li>
            </ul>
          </div>
        </section>

        <section className="donation-card" aria-labelledby="donation-form-title">
          <div className="donation-card__head">
            <div>
              <StatusBadge className="badge--dark">{t("donation.form.badge")}</StatusBadge>
              <h2 id="donation-form-title" className="donation-card__title">
                {t("donation.form.title")}
              </h2>
            </div>
            <img className="brand-mark" src={mark} alt="" width={40} height={40} />
          </div>
        </section>
      </div>
    </>
  );
}
