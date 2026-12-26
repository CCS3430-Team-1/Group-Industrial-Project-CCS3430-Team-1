import { useCallback, useEffect, useState } from "react";
import { ListApiError } from "./api/list";
import { useAuth } from "./auth/AuthContext";

interface ListResult<Query, List> {
  query: Query;
  attempt: number;
  list?: List;
  errorMessage?: string;
}

export interface ListState<List> {
  list?: List;
  errorMessage?: string;
  isLoading: boolean;
  retry: () => void;
}

function getErrorMessage(error: unknown): string {
  const status = error instanceof ListApiError ? error.status : undefined;
  if (status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (status === 403) {
    return "Your account doesn't have access to this list.";
  }
  return "Something went wrong. Please try again.";
}

export function useList<Query, List>(
  query: Query,
  loadList: (query: Query, signal: AbortSignal) => Promise<List>,
): ListState<List> {
  const { refreshSession } = useAuth();
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<ListResult<Query, List> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadList(query, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setResult({ query, attempt, list });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ListApiError && error.status === 401) {
          void refreshSession();
          return;
        }
        setResult({ query, attempt, errorMessage: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [query, attempt, loadList, refreshSession]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return {
    list: result?.list,
    errorMessage: result?.errorMessage,
    isLoading: result?.query !== query || result.attempt !== attempt,
    retry,
  };
}
