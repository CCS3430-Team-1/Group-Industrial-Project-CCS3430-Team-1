import { useEffect, useRef, type ReactNode } from "react";
import { FormErrorSummary } from "@welead/ui";

interface RowActionMessageProps {
  /** What was done, once it is done. */
  children: ReactNode;
  errorTitle: string;
  errorMessage: string | null;
}

/** Result of a row action, above the list. */
export function RowActionMessage({
  children,
  errorTitle,
  errorMessage,
}: RowActionMessageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hasMessage = Boolean(children || errorMessage);

  // Brings the message into view: the row, and its button, can be far down or gone.
  useEffect(() => {
    if (hasMessage) ref.current?.focus();
  }, [hasMessage]);

  if (!hasMessage) return null;

  return (
    <div ref={ref} tabIndex={-1}>
      {errorMessage ? (
        <FormErrorSummary title={errorTitle} message={errorMessage} />
      ) : (
        <p className="admin-page-description" role="status">
          {children}
        </p>
      )}
    </div>
  );
}
