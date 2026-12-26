import type { ApiErrorDetail } from "./auth";
import { getApiUrl } from "./url";

interface ErrorBody {
  error?: { details?: ApiErrorDetail[] };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly details: readonly ApiErrorDetail[] = [],
  ) {
    super(`Request failed with status ${status}`);
    this.name = "ApiError";
  }
}

async function getErrorDetails(response: Response): Promise<ApiErrorDetail[]> {
  try {
    const body = (await response.json()) as ErrorBody;
    return body.error?.details ?? [];
  } catch {
    return [];
  }
}

async function requestJson<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(getApiUrl(path), {
      credentials: "include",
      ...init,
    });
  } catch {
    throw new ApiError(0);
  }

  if (!response.ok) {
    throw new ApiError(response.status, await getErrorDetails(response));
  }

  return (await response.json()) as T;
}

export function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return requestJson<T>(path, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });
}

export function putJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "PUT",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
