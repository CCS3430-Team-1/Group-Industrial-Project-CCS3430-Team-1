import { useState } from "react";
import { useTranslation } from "react-i18next";
import { WELEAD_CONTACT_EMAIL } from "../routes";
import { ContentError } from "./ContentError";
import type { ContentState } from "./usePageContent";

/** "GR0801406610661002002033847" -> "GR08 0140 6610 6610 0200 2033 847" */
export function formatIban(iban: string): string {
  return iban.replace(/\s/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}

/** IBAN and account holder for donors who prefer a bank transfer. */
export function BankTransfer({
  id,
  state,
  onRetry,
  titleAs: Title = "h3",
}: {
  id: string;
  state: ContentState;
  onRetry: () => void;
  /** Heading level that fits where the section sits. */
  titleAs?: "h2" | "h3";
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  let body;
  if (state.status === "loading") {
    body = <p>{t("donation.content.loading")}</p>;
  } else if (state.status === "error") {
    body = <ContentError onRetry={onRetry} />;
  } else {
    const { iban, accountHolder } = state.content;
    const copy = () => {
      navigator.clipboard?.writeText(iban).then(
        () => setCopied(true),
        () => setCopied(false),
      );
    };
    body = (
      <>
        <div className="bank-transfer__box">
          <dl className="bank-transfer__details">
            <div>
              <dt>{t("donation.bank.ibanLabel")}</dt>
              <dd className="bank-transfer__iban">{formatIban(iban)}</dd>
            </div>
            <div>
              <dt>{t("donation.bank.holderLabel")}</dt>
              <dd>{accountHolder}</dd>
            </div>
          </dl>
          <button type="button" className="wl-btn wl-btn--primary wl-btn--sm" onClick={copy}>
            {t("donation.bank.copy")}
          </button>
        </div>
        <p className="bank-transfer__status" role="status">
          {copied ? t("donation.bank.copied") : ""}
        </p>
        <p className="bank-transfer__note">
          {t("donation.bank.note", { email: WELEAD_CONTACT_EMAIL })}
        </p>
      </>
    );
  }

  return (
    <section id={id} className="bank-transfer" aria-labelledby={`${id}-title`}>
      <Title id={`${id}-title`} className="bank-transfer__title">
        {t("donation.bank.title")}
      </Title>
      {body}
    </section>
  );
}
