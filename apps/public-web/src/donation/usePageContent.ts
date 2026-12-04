import { useCallback, useEffect, useState } from "react";
import { getContent, type Locale, type PageContent } from "../api/client";

export type ContentState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; content: PageContent };

/** Why-donate text, impact numbers and IBAN from GET /content, in the page language. */
export function usePageContent(locale: Locale): { state: ContentState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const key = `${locale}#${attempt}`;
  // The answer is stored with the request it belongs to, so a new language or
  // a retry shows "loading" until its own answer arrives.
  const [result, setResult] = useState<{ key: string; state: ContentState } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getContent(locale, controller.signal).then(
      (content) => setResult({ key, state: { status: "ready", content } }),
      () => {
        if (!controller.signal.aborted) setResult({ key, state: { status: "error" } });
      },
    );
    return () => controller.abort();
  }, [locale, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state: result?.key === key ? result.state : { status: "loading" }, retry };
}
