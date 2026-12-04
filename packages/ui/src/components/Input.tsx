import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "../utils/cn";
import { FieldError } from "./FormError";

interface BaseFieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  fullWidth?: boolean;
  containerClassName?: string;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix">, BaseFieldProps {
  prefix?: ReactNode;
  suffix?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    hint,
    error,
    prefix,
    suffix,
    fullWidth = true,
    required,
    disabled,
    className,
    containerClassName,
    "aria-describedby": ariaDescribedBy,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = cn(ariaDescribedBy, hintId, errorId) || undefined;

  return (
    <div className={cn("wl-field", fullWidth && "wl-field--full", containerClassName)}>
      {label && (
        <label className="wl-field__label" htmlFor={inputId}>
          {label}
          {required && (
            <span className="wl-field__required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div
        className={cn(
          "wl-input-wrap",
          Boolean(error) && "wl-input-wrap--error",
          disabled && "wl-input-wrap--disabled",
        )}
      >
        {prefix && <span className="wl-input__affix wl-input__affix--prefix">{prefix}</span>}
        <input
          ref={ref}
          id={inputId}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn("wl-input", className)}
          {...rest}
        />
        {suffix && <span className="wl-input__affix wl-input__affix--suffix">{suffix}</span>}
      </div>
      {hint && (
        <p id={hintId} className="wl-field__hint">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, BaseFieldProps {}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  {
    id,
    label,
    hint,
    error,
    fullWidth = true,
    required,
    disabled,
    className,
    containerClassName,
    "aria-describedby": ariaDescribedBy,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = cn(ariaDescribedBy, hintId, errorId) || undefined;

  return (
    <div className={cn("wl-field", fullWidth && "wl-field--full", containerClassName)}>
      {label && (
        <label className="wl-field__label" htmlFor={inputId}>
          {label}
          {required && (
            <span className="wl-field__required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div
        className={cn(
          "wl-input-wrap",
          Boolean(error) && "wl-input-wrap--error",
          disabled && "wl-input-wrap--disabled",
        )}
      >
        <textarea
          ref={ref}
          id={inputId}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn("wl-textarea", className)}
          {...rest}
        />
      </div>
      {hint && (
        <p id={hintId} className="wl-field__hint">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, BaseFieldProps {
  options?: ReadonlyArray<SelectOption>;
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    id,
    label,
    hint,
    error,
    options,
    placeholder,
    fullWidth = true,
    required,
    disabled,
    className,
    containerClassName,
    children,
    "aria-describedby": ariaDescribedBy,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = cn(ariaDescribedBy, hintId, errorId) || undefined;

  return (
    <div className={cn("wl-field", fullWidth && "wl-field--full", containerClassName)}>
      {label && (
        <label className="wl-field__label" htmlFor={inputId}>
          {label}
          {required && (
            <span className="wl-field__required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div
        className={cn(
          "wl-input-wrap",
          Boolean(error) && "wl-input-wrap--error",
          disabled && "wl-input-wrap--disabled",
        )}
      >
        <select
          ref={ref}
          id={inputId}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn("wl-select", className)}
          {...rest}
        >
          {placeholder !== undefined && (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          )}
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
      </div>
      {hint && (
        <p id={hintId} className="wl-field__hint">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
});

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
    BaseFieldProps {
  label: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  {
    id,
    label,
    hint,
    error,
    fullWidth = true,
    disabled,
    className,
    containerClassName,
    "aria-describedby": ariaDescribedBy,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = cn(ariaDescribedBy, hintId, errorId) || undefined;

  return (
    <div className={cn("wl-field", fullWidth && "wl-field--full", containerClassName)}>
      <label className={cn("wl-checkbox", disabled && "wl-checkbox--disabled")} htmlFor={inputId}>
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn("wl-checkbox__control", className)}
          {...rest}
        />
        <span className="wl-checkbox__label">{label}</span>
      </label>
      {hint && (
        <p id={hintId} className="wl-field__hint">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
});
