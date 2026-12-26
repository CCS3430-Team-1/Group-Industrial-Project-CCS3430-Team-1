import { getApiUrl } from "./url";

export class ListApiError extends Error {
  constructor(readonly status: number) {
    super(`List request failed with status ${status}`);
    this.name = "ListApiError";
  }
}

export async function fetchList<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(getApiUrl(path), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch {
    throw new ListApiError(0);
  }

  if (!response.ok) {
    throw new ListApiError(response.status);
  }

  return (await response.json()) as T;
}
