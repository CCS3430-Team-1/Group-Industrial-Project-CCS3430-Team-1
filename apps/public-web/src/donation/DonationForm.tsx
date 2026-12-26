import { Button, Checkbox, FormErrorSummary, Input, type FormErrorItem } from "@welead/ui";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import mark from "../assets/welead-mark.png";
import { ApiError, createDonation, type DonationType, type Locale } from "../api/client";
import { paths } from "../routes";
import {
  DEFAULT_PRESET,
  PRESET_EUROS,
  formatEuros,
  validateAmount,
  type AmountError,
  type PresetEuros,
} from "./amount";
import { BankTransfer } from "./BankTransfer";
import { validateEmail, validateName, type EmailError, type NameError } from "./donor";
import { goToCheckout } from "./navigation";
import type { ContentState } from "./usePageContent";

type Field = "amount" | "name" | "email";

/** Amount and frequency to start from, e.g. when the donor comes back to try a failed payment again. */
export interface DonationPrefill {
  amountCents: number;
  type: DonationType;
}

/** A preset button when the amount is one, otherwise the "other amount" field ("12.50"). */
function startingAmount(prefill: DonationPrefill | undefined): { preset: PresetEuros | null; other: string } {
  if (!prefill || !("cents" in validateAmount(String(prefill.amountCents / 100)))) {
    return { preset: DEFAULT_PRESET, other: "" };
  }
  const euros = prefill.amountCents / 100;
  const preset = PRESET_EUROS.find((p) => p === euros);
  if (preset !== undefined) return { preset, other: "" };
  return { preset: null, other: prefill.amountCents % 100 === 0 ? String(euros) : euros.toFixed(2) };
}
type FieldErrors = { amount?: AmountError; name?: NameError; email?: EmailError };
type FormError = "provider" | "busy" | "network" | "generic";

const FIELD_IDS: Record<Field, string> = {
  amount: "donation-other-amount",
  name: "donor-name",
  email: "donor-email",
};

/** Contract field names in a 400 VALIDATION_ERROR, mapped to our fields and a fitting message. */
const API_FIELDS: Record<string, [Field, AmountError | NameError | EmailError]> = {
  amountCents: ["amount", "format"],
  fullName: ["name", "short"],
  email: ["email", "invalid"],
};

/**
 * The donation form (T16, #27): one-off or monthly, €5 / €20 / €50 or another
 * amount, name, e-mail and the unticked newsletter opt-in. Creates the
 * donation and sends the browser to the provider's hosted checkout.
 */
export function DonationForm({
  locale,
  content,
  onRetryContent,
  prefill,
}: {
  locale: Locale;
  content: ContentState;
  onRetryContent: () => void;
  prefill?: DonationPrefill;
}) {
  const { t } = useTranslation();
  const bankId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [type, setType] = useState<DonationType>(prefill?.type === "MONTHLY" ? "MONTHLY" : "ONE_OFF");
  const [preset, setPreset] = useState<PresetEuros | null>(() => startingAmount(prefill).preset);
  const [otherAmount, setOtherAmount] = useState(() => startingAmount(prefill).other);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<FormError | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [focusSummary, setFocusSummary] = useState(0);

  // Back from the checkout page: the browser may restore this page as it was left.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setSubmitting(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (focusSummary > 0) summaryRef.current?.querySelector<HTMLElement>("[role=alert]")?.focus();
  }, [focusSummary]);

  const amountInput = preset === null ? otherAmount : String(preset);
  const amount = validateAmount(amountInput);
  const amountCents = "cents" in amount ? amount.cents : null;

  const check = {
    amount: (): AmountError | undefined => ("error" in amount ? amount.error : undefined),
    name: (): NameError | undefined => validateName(name) ?? undefined,
    email: (): EmailError | undefined => validateEmail(email) ?? undefined,
  };

  /** Blur: show a field's error once the donor leaves it with something typed. */
  const validateOnBlur = (field: Field, value: string) => {
    if (value.trim() === "") return;
    setErrors((prev) => ({ ...prev, [field]: check[field]() }));
  };

  /** Typing clears that field's error straight away; it comes back on blur or submit. */
  const clearError = (field: Field) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setFormError(null);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const next: FieldErrors = { amount: check.amount(), name: check.name(), email: check.email() };
    setErrors(next);
    setFormError(null);
    if (next.amount || next.name || next.email || amountCents === null) {
      setShowSummary(true);
      setFocusSummary((n) => n + 1);
      return;
    }

    setShowSummary(false);
    setSubmitting(true);
    try {
      const checkout = await createDonation({
        amountCents,
        type,
        fullName: name.trim(),
        email: email.trim(),
        newsletterOptIn,
        locale,
      });
      if (!goToCheckout(checkout.checkoutUrl)) {
        setFormError("generic");
        setSubmitting(false);
      }
      // Otherwise the browser is leaving for the checkout: keep the busy state.
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        const fromApi: FieldErrors = {};
        for (const detail of error.details) {
          const mapped = detail.field ? API_FIELDS[detail.field] : undefined;
          if (mapped) Object.assign(fromApi, { [mapped[0]]: mapped[1] });
        }
        if (Object.keys(fromApi).length > 0) {
          setErrors(fromApi);
          setShowSummary(true);
        } else {
          setFormError("generic");
        }
      } else if (error instanceof ApiError && error.status === 502) {
        setFormError("provider");
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError("busy");
      } else if (error instanceof ApiError && error.status === 0) {
        setFormError("network");
      } else {
        setFormError("generic");
      }
      setFocusSummary((n) => n + 1);
    }
  };

  const message = (field: Field) => {
    const key = errors[field];
    return key ? t(`donation.errors.${field}.${key}` as `donation.errors.amount.required`) : undefined;
  };

  const labels: Record<Field, string> = {
    amount: t("donation.form.amount.legend"),
    name: t("donation.form.name.label"),
    email: t("donation.form.email.label"),
  };
  const summaryItems: FormErrorItem[] = showSummary
    ? (Object.keys(FIELD_IDS) as Field[])
        .filter((field) => errors[field])
        .map((field) => ({ field: labels[field], message: message(field) ?? "", fieldId: FIELD_IDS[field] }))
    : [];

  /** Error, blur and change wiring shared by the three text fields. */
  const bind = (field: Field, setValue: (value: string) => void) => ({
    id: FIELD_IDS[field],
    error: message(field),
    onBlur: (event: { target: { value: string } }) => validateOnBlur(field, event.target.value),
    onChange: (event: { target: { value: string } }) => {
      setValue(event.target.value);
      clearError(field);
    },
  });
  const amountField = bind("amount", (value) => {
    setPreset(null);
    setOtherAmount(value);
  });
  const nameField = bind("name", setName);
  const emailField = bind("email", setEmail);

  const submitLabel = submitting
    ? t("donation.form.submitting")
    : amountCents === null
      ? t("donation.form.submit")
      : t(type === "MONTHLY" ? "donation.form.submitMonthly" : "donation.form.submitAmount", {
          amount: formatEuros(amountCents, locale),
        });

  return (
    <section className="donation-card" aria-labelledby="donation-form-title">
      <div className="donation-card__head">
        <div>
          <span className="wl-badge badge--dark">{t("donation.form.badge")}</span>
          <h2 id="donation-form-title" className="donation-card__title">
            {t("donation.form.title")}
          </h2>
        </div>
        <img className="brand-mark" src={mark} alt="" width={40} height={40} />
      </div>

      <form className="donation-form" onSubmit={onSubmit} noValidate>
        <div ref={summaryRef}>
          <FormErrorSummary
            title={summaryItems.length > 0 ? t("donation.errors.summaryTitle") : undefined}
            errors={summaryItems}
            message={formError ? t(`donation.errors.${formError}`) : null}
          />
        </div>

        <fieldset className="choice-group">
          <legend className="choice-group__legend">{t("donation.form.frequency.legend")}</legend>
          <div className="choice-group__options choice-group__options--2">
            {(["ONE_OFF", "MONTHLY"] as const).map((value) => (
              <label key={value} className="choice">
                <input
                  type="radio"
                  name="type"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="choice__input"
                />
                <span className="choice__label">
                  {t(value === "MONTHLY" ? "donation.form.frequency.monthly" : "donation.form.frequency.oneOff")}
                </span>
              </label>
            ))}
          </div>
          {type === "MONTHLY" && <p className="donation-form__note">{t("donation.form.frequency.monthlyNote")}</p>}
        </fieldset>

        <fieldset className="choice-group">
          <legend className="choice-group__legend">{t("donation.form.amount.legend")}</legend>
          <div className="choice-group__options choice-group__options--3">
            {PRESET_EUROS.map((euros) => (
              <label key={euros} className="choice">
                <input
                  type="radio"
                  name="preset"
                  value={euros}
                  checked={preset === euros}
                  onChange={() => {
                    setPreset(euros);
                    setOtherAmount("");
                    clearError("amount");
                  }}
                  className="choice__input"
                />
                <span className="choice__label">{formatEuros(euros * 100, locale)}</span>
              </label>
            ))}
          </div>
          <Input
            {...amountField}
            label={t("donation.form.amount.other")}
            hint={t("donation.form.amount.otherHint")}
            prefix="€"
            inputMode="decimal"
            autoComplete="off"
            value={otherAmount}
            onFocus={() => setPreset(null)}
          />
        </fieldset>

        <Input
          {...nameField}
          label={t("donation.form.name.label")}
          required
          autoComplete="name"
          maxLength={120}
          value={name}
        />

        <Input
          {...emailField}
          label={t("donation.form.email.label")}
          hint={t("donation.form.email.hint")}
          type="email"
          required
          autoComplete="email"
          spellCheck={false}
          maxLength={254}
          value={email}
        />

        <Checkbox
          id="newsletter-opt-in"
          label={t("donation.form.newsletter")}
          checked={newsletterOptIn}
          onChange={(event) => setNewsletterOptIn(event.target.checked)}
        />

        {/* A new tab, so that nothing typed in the form is lost. */}
        <p className="donation-form__note">
          {t("donation.form.privacyNote")}{" "}
          <Link to={paths.privacy} target="_blank">{t("donation.form.privacyLink")}</Link>
        </p>

        <div className="donation-form__footer">
          <button
            type="button"
            className="bank-toggle"
            aria-expanded={bankOpen}
            aria-controls={bankId}
            onClick={() => setBankOpen((open) => !open)}
          >
            {t("donation.bank.toggle")}
          </button>
          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            {submitLabel}
          </Button>
        </div>
        <p className="donation-form__checkout-note">{t("donation.form.checkoutNote")}</p>
      </form>

      {bankOpen && <BankTransfer id={bankId} state={content} onRetry={onRetryContent} />}
    </section>
  );
}
