import { Button, FormErrorSummary } from "@welead/ui";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ApiError, cancelSubscription } from "../api/client";
import { StatusIcon } from "../components/StatusIcon";
import { usePageTitle } from "../i18n/usePageTitle";
import { WELEAD_CONTACT_EMAIL, WELEAD_SITE_URL } from "../routes";

/** Length of `SubscriptionCancel.token` in the contract. */
const TOKEN = /^.{32,128}$/;

type CancelState =
  | { phase: "confirm" | "sending" | "error" }
  | { phase: "stopped"; cancelledAt: string }
  /** No usable token in the link, or the API does not know it. */
  | { phase: "unknown" };

/** The day in Greece, as in the donor's e-mails. */
function formatDay(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : language, {
    dateStyle: "long",
    timeZone: "Europe/Athens",
  }).format(new Date(iso));
}

/**
 * Where the "Stop my monthly donation" link in the donor's first confirmation
 * e-mail leads, with the secret token as `?token=` (#65). Nothing is sent
 * until the donor presses the button: mail scanners open links in e-mails.
 * Stopping twice is harmless, the API answers with the first date.
 */
export function CancelMonthlyPage() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<CancelState>(() => ({ phase: TOKEN.test(token) ? "confirm" : "unknown" }));
  const outcome = state.phase === "stopped" || state.phase === "unknown" ? state.phase : "confirm";
  usePageTitle(t(`cancelMonthly.${outcome}.title`));
  const heading = useRef<HTMLHeadingElement>(null);
  const stopButton = useRef<HTMLButtonElement>(null);

  // The pressed button is gone (or was disabled), so keyboard and screen
  // reader users are taken to the outcome, or back to the button to retry.
  const answered = useRef(false);
  useEffect(() => {
    if (!answered.current) return;
    if (state.phase === "error") stopButton.current?.focus();
    else if (state.phase !== "sending") heading.current?.focus();
  }, [state.phase]);

  const stop = async () => {
    answered.current = true;
    setState({ phase: "sending" });
    try {
      const { cancelledAt } = await cancelSubscription(token);
      setState({ phase: "stopped", cancelledAt });
    } catch (error) {
      const badLink = error instanceof ApiError && (error.status === 400 || error.status === 404);
      setState({ phase: badLink ? "unknown" : "error" });
    }
  };

  if (state.phase === "stopped" || state.phase === "unknown") {
    const stopped = state.phase === "stopped";
    return (
      <section className="container result" aria-labelledby="result-title">
        <StatusIcon tone={stopped ? "success" : "failed"} />
        <h1 id="result-title" className="result__title" ref={heading} tabIndex={-1}>
          {t(`cancelMonthly.${state.phase}.title`)}
        </h1>
        {stopped && (
          <p className="result__summary">
            {t("cancelMonthly.stopped.since", { date: formatDay(state.cancelledAt, i18n.resolvedLanguage ?? "en") })}
          </p>
        )}
        <p className="result__text">
          {stopped ? t("cancelMonthly.stopped.text") : t("cancelMonthly.unknown.text", { email: WELEAD_CONTACT_EMAIL })}
        </p>
        <div className="result__actions">
          {!stopped && (
            <a className="wl-btn wl-btn--secondary wl-btn--md" href={`mailto:${WELEAD_CONTACT_EMAIL}`}>
              {t("cancelMonthly.unknown.action")}
            </a>
          )}
          <a className="text-link" href={WELEAD_SITE_URL}>{t("result.actions.backToSite")}</a>
        </div>
      </section>
    );
  }

  const sending = state.phase === "sending";
  return (
    <section className="container result" aria-labelledby="result-title">
      <h1 id="result-title" className="result__title">{t("cancelMonthly.confirm.title")}</h1>
      <p className="result__text">{t("cancelMonthly.confirm.text")}</p>
      {state.phase === "error" && (
        <FormErrorSummary message={t("cancelMonthly.error", { email: WELEAD_CONTACT_EMAIL })} />
      )}
      <div className="result__actions">
        <Button ref={stopButton} variant="secondary" loading={sending} onClick={() => void stop()}>
          {t(sending ? "cancelMonthly.confirm.stopping" : "cancelMonthly.confirm.stop")}
        </Button>
        <a className="text-link" href={WELEAD_SITE_URL}>{t("cancelMonthly.confirm.keep")}</a>
      </div>
    </section>
  );
}
