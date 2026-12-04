import { useTranslation } from "react-i18next";

/**
 * Where the payment provider sends the donor back (?s=<orderCode>). T17 (#28)
 * reports the return to the API, polls the donation status and moves on to
 * the thank-you, failed or cancelled page; until then the waiting state shows.
 */
export function PaymentReturnPage() {
  const { t } = useTranslation();
  return (
    <section className="container result" aria-labelledby="result-title" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <h1 id="result-title" className="result__title">{t("result.pending.title")}</h1>
      <p className="result__text">{t("result.pending.text")}</p>
    </section>
  );
}
