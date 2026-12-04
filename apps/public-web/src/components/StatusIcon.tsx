export type StatusTone = "success" | "failed" | "cancelled";

/** Outlined status icons from the result-page design (yellow line on green). Decorative. */
export function StatusIcon({ tone }: { tone: StatusTone }) {
  return (
    <svg className="status-icon" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {tone === "failed" ? (
        <>
          <circle cx="24" cy="24" r="22" />
          <path d="M24 12 L37 34 H11 Z" />
          <path d="M24 20 V27" />
          <path d="M24 30.5 V31" />
        </>
      ) : tone === "success" ? (
        <>
          <circle cx="24" cy="24" r="22" />
          <path d="M14 24 L21 31 L35 16" />
        </>
      ) : (
        <>
          <circle cx="24" cy="24" r="22" />
          <path d="M16 16 L32 32" />
          <path d="M32 16 L16 32" />
        </>
      )}
    </svg>
  );
}
