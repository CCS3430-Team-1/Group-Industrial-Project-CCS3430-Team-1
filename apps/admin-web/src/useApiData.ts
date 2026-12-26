import { useCallback, useEffect, useState } from "react";
import { AuthApiError } from "./api/auth";
import { ApiError } from "./api/request";
import { useAuth } from "./auth/AuthContext";

interface ApiDataResult<Query, Data> {
  query: Query;
  attempt: number;
  data?: Data;
  errorMessage?: string;
}

export interface ApiDataState<Data> {
  data?: Data;
  errorMessage?: string;
  isLoading: boolean;
  retry: () => void;
}

function getStatus(error: unknown): number | undefined {
  if (error instanceof ApiError || error instanceof AuthApiError) {
    return error.status;
  }
  return undefined;
}

function getErrorMessage(error: unknown): string {
  const status = getStatus(error);
  if (status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (status === 403) {
    return "Your account doesn't have access to this page.";
  }
  return "Something went wrong. Please try again.";
}

export function useApiData<Query, Data>(
  query: Query,
  loadData: (query: Query, signal: AbortSignal) => Promise<Data>,
): ApiDataState<Data> {
  const { refreshSession } = useAuth();
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<ApiDataResult<Query, Data> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadData(query, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult({ query, attempt, data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (getStatus(error) === 401) {
          void refreshSession();
          return;
        }
        setResult({ query, attempt, errorMessage: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [query, attempt, loadData, refreshSession]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return {
    data: result?.data,
    errorMessage: result?.errorMessage,
    isLoading: result?.query !== query || result.attempt !== attempt,
    retry,
  };
}
