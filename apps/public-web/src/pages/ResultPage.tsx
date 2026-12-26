import { StatusBadge, type StatusTone as BadgeTone } from "@welead/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
import { getDonationStatus, type DonationStatusView, type Locale } from "../api/client";
import { StatusIcon, type StatusTone } from "../components/StatusIcon";
import { formatEuros } from "../donation/amount";
import { BankTransfer } from "../donation/BankTransfer";
import type { DonationPrefill } from "../donation/DonationForm";
import { isDonationRef, isFinal, resultLink, toneOf, type ResultState } from "../donation/paymentReturn";
import { usePageContent } from "../donation/usePageContent";
import { usePageTitle } from "../i18n/usePageTitle";
import { WELEAD_CONTACT_EMAIL, WELEAD_SITE_URL, paths } from "../routes";

const badgeTone: Record<StatusTone, BadgeTone> = {
  success: "success",
  failed: "warning",
  cancelled: "neutral",
};

/** @welead/ui button look for links that leave the page. */
const buttonLink = "wl-btn wl-btn--secondary wl-btn--md";

/**
 * The donation from `?ref=`: handed over by the return page, or asked from
 * `GET /donations/{ref}/status` after a reload. Null while unknown; the page
 * reads fine without it.
 */
function useDonation(ref: string | null, handedOver: DonationStatusView | undefined): DonationStatusView | null {
  const passed = handedOver && handedOver.ref === ref ? handedOver : null;
  const [fetched, setFetched] = useState<DonationStatusView | null>(null);

  useEffect(() => {
    if (passed || !isDonationRef(ref)) return;
    const controller = new AbortController();
    getDonationStatus(ref, controller.signal).then(setFetched, () => {});
    return () => controller.abort();
  }, [passed, ref]);

  return passed ?? (fetched?.ref === ref ? fetched : null);
}

/**
 * Thank-you, failed and cancelled pages (design: T05, #16; T17, #28): the
 * outcome, what was donated, the e-mail the donor gets, and for a payment
 * that did not go through, a way to try again or give by bank transfer.
 */
export function ResultPage({ variant }: { variant: StatusTone }) {
  const { t, i18n } = useTranslation();
  usePageTitle(t(`result.${variant}.title`));
  const [params] = useSearchParams();
  const location = useLocation();
  const handedOver = (location.state as ResultState | null)?.donation;
  const donation = useDonation(params.get("ref"), handedOver);

  // A link or bookmark can name the wrong page: the donation's status decides.
  if (donation && isFinal(donation.status) && toneOf(donation.status) !== variant) {
    const next: ResultState = { donation };
    return <Navigate to={resultLink({ ...donation, status: donation.status })} replace state={next} />;
  }

  const amount = donation ? formatEuros(donation.amountCents, i18n.resolvedLanguage ?? "en") : null;
  const monthly = donation?.type === "MONTHLY";
  const prefill: DonationPrefill | undefined = donation
    ? { amountCents: donation.amountCents, type: donation.type }
    : undefined;

  return (
    <section className="container result" aria-labelledby="result-title">
      <StatusIcon tone={variant} />
      <StatusBadge tone={badgeTone[variant]}>{t(`result.${variant}.badge`)}</StatusBadge>
      <h1 id="result-title" className="result__title">
        {t(`result.${variant}.title`)}
      </h1>
      {amount && (
        <p className="result__summary">
          {t(monthly ? "result.summary.monthly" : "result.summary.oneOff", { amount })}
        </p>
      )}
      <p className="result__text">{t(`result.${variant}.text`)}</p>

      {variant === "success" && (
        <ul className="result__notes">
          <li>{t("result.success.email")}</li>
          {monthly && <li>{t("result.success.monthly")}</li>}
        </ul>
      )}
      {variant === "failed" && (
        <p className="result__text">{t("result.failed.help", { email: WELEAD_CONTACT_EMAIL })}</p>
      )}

      <div className="result__actions">
        {variant === "success" && (
          <>
            <a className="text-link" href={WELEAD_SITE_URL}>{t("result.actions.backToSite")}</a>
            <Link className="text-link" to={paths.donation}>{t("result.actions.donateAgain")}</Link>
          </>
        )}
        {variant === "failed" && (
          <Link className={buttonLink} to={paths.donation} state={prefill && { prefill }}>
            {t("result.actions.tryAgain")}
          </Link>
        )}
        {variant === "cancelled" && (
          <>
            <Link className={buttonLink} to={paths.donation} state={prefill && { prefill }}>
              {t("result.actions.backToForm")}
            </Link>
            <a className="text-link" href={WELEAD_SITE_URL}>{t("result.actions.backToSite")}</a>
          </>
        )}
      </div>

      {variant !== "success" && <BankAlternative />}
    </section>
  );
}

/** The IBAN alternative for a donor whose card payment did not go through. */
function BankAlternative() {
  const { i18n } = useTranslation();
  const locale: Locale = i18n.resolvedLanguage === "el" ? "el" : "en";
  const { state, retry } = usePageContent(locale);
  return (
    <div className="result__bank">
      <BankTransfer id="result-bank" state={state} onRetry={retry} titleAs="h2" />
    </div>
  );
}
