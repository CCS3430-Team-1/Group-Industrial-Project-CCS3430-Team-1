import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils/cn";

export interface FieldErrorProps extends HTMLAttributes<HTMLParagraphElement> {
  message?: ReactNode;
}

export function FieldError({ message, className, id, ...rest }: FieldErrorProps) {
  if (!message) {
    return null;
  }

  return (
    <p id={id} role="alert" className={cn("wl-field-error", className)} {...rest}>
      <span aria-hidden="true">!</span>
      <span>{message}</span>
    </p>
  );
}

export interface FormErrorItem {
  field?: string;
  message: string;
  fieldId?: string;
}

export interface FormErrorSummaryProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  message?: string | null;
  errors?: ReadonlyArray<string | FormErrorItem>;
  onDismiss?: () => void;
  dismissLabel?: string;
}

function normalizeErrorItem(item: string | FormErrorItem): FormErrorItem {
  return typeof item === "string" ? { message: item } : item;
}

export function FormErrorSummary({
  title,
  message,
  errors,
  onDismiss,
  dismissLabel = "Dismiss",
  className,
  ...rest
}: FormErrorSummaryProps) {
  const normalizedErrors = (errors ?? [])
    .map(normalizeErrorItem)
    .filter((item) => item.message.trim().length > 0);
  const hasMessage = Boolean(message && message.trim().length > 0);

  if (!hasMessage && normalizedErrors.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      tabIndex={-1}
      className={cn("wl-form-error", className)}
      {...rest}
    >
      <div className="wl-form-error__header">
        <div>
          {title && <p className="wl-form-error__title">{title}</p>}
          {hasMessage && <p className="wl-form-error__message">{message}</p>}
        </div>
        {onDismiss && (
          <button
            type="button"
            className="wl-form-error__dismiss"
            onClick={onDismiss}
            aria-label={dismissLabel}
          >
            ×
          </button>
        )}
      </div>
      {normalizedErrors.length > 0 && (
        <ul className="wl-form-error__list">
          {normalizedErrors.map((item, index) => {
            const key = `${item.fieldId ?? item.field ?? "err"}-${index}`;
            const label = item.field ? `${item.field}: ${item.message}` : item.message;

            return (
              <li key={key}>
                {item.fieldId ? (
                  <a className="wl-form-error__link" href={`#${item.fieldId}`}>
                    {label}
                  </a>
                ) : (
                  label
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Alias for FormErrorSummary for concise imports. */
export const FormError = FormErrorSummary;
