import { useTranslation } from "react-i18next";
import { Link, Navigate, useSearchParams } from "react-router";
import type { PaymentReturn } from "../api/client";
import { resultLink, usePaymentReturn, type ResultState } from "../donation/paymentReturn";
import { usePageTitle } from "../i18n/usePageTitle";
import { paths } from "../routes";

const buttonLink = "wl-btn wl-btn--secondary wl-btn--md";

/**
 * Where the payment provider sends the donor back, with the order code as
 * `?s=`: Viva's success and failure URLs, and the stub provider's URL
 * (treated as success, since the stub has no checkout page to cancel on).
 * Reports the return, waits for the final status and moves on to the
 * thank-you, failed or cancelled page (T17, #28).
 */
export function PaymentReturnPage({ result }: { result: PaymentReturn["result"] }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { state, retry } = usePaymentReturn(result, params.get("s"));
  const title =
    state.phase === "checking" || state.phase === "done"
      ? t("result.pending.title")
      : t(`result.${state.phase}.title`);
  usePageTitle(title);

  if (state.phase === "done") {
    const next: ResultState = { donation: state.donation };
    return <Navigate to={resultLink(state.donation)} replace state={next} />;
  }

  const retryButton = (
    <button type="button" className={buttonLink} onClick={retry}>
      {t(state.phase === "slow" ? "result.slow.retry" : "result.error.retry")}
    </button>
  );

  return (
    <section className="container result" aria-labelledby="result-title" aria-live="polite">
      {state.phase === "checking" && <span className="spinner" aria-hidden="true" />}
      <h1 id="result-title" className="result__title">
        {title}
      </h1>
      <p className="result__text">
        {state.phase === "checking" ? t("result.pending.text") : t(`result.${state.phase}.text`)}
      </p>

      {state.phase !== "checking" && (
        <div className="result__actions">
          {state.phase === "unknown" ? (
            <Link className={buttonLink} to={paths.donation}>{t("result.actions.backToForm")}</Link>
          ) : (
            retryButton
          )}
        </div>
      )}
    </section>
  );
}
