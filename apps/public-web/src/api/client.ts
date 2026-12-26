import type { components } from "../../../../packages/api-client/src/generated/openapi";

/** Types generated from openapi/openapi.yaml (packages/api-client). */
export type PageContent = components["schemas"]["PageContent"];
export type DonationCreate = components["schemas"]["DonationCreate"];
export type DonationCheckout = components["schemas"]["DonationCheckout"];
export type DonationType = components["schemas"]["DonationType"];
export type DonationStatusView = components["schemas"]["DonationStatusView"];
export type PaymentReturn = components["schemas"]["PaymentReturn"];
export type SubscriptionCancelled = components["schemas"]["SubscriptionCancelled"];
export type Locale = components["schemas"]["Locale"];
type ErrorBody = components["schemas"]["Error"];

/** Same origin: the Vite dev server and the Nginx web container proxy /api to the API. */
export const API_BASE = "/api/v1";

export interface ErrorDetail {
  field?: string;
  message: string;
}

/** A failed call. `status` 0 means the request never got an answer (offline, DNS, CORS). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(`${status} ${code}`);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_BASE + path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(0, "NETWORK_ERROR");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorBody | null;
    throw new ApiError(
      response.status,
      body?.error?.code ?? `HTTP_${response.status}`,
      body?.error?.details ?? [],
    );
  }
  return (await response.json()) as T;
}

export function getContent(locale: Locale, signal?: AbortSignal): Promise<PageContent> {
  return request<PageContent>(`/content?locale=${encodeURIComponent(locale)}`, { signal });
}

export function createDonation(donation: DonationCreate): Promise<DonationCheckout> {
  return request<DonationCheckout>("/donations", {
    method: "POST",
    body: JSON.stringify(donation),
  });
}

/** Tells the API which return URL the provider sent the donor to. `failure` cancels a still-pending donation. */
export function reportPaymentReturn(body: PaymentReturn, signal?: AbortSignal): Promise<DonationStatusView> {
  return request<DonationStatusView>("/payments/return", {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

/** Stops a monthly donation, with the token from the donor's cancel link. Safe to repeat. */
export function cancelSubscription(token: string): Promise<SubscriptionCancelled> {
  return request<SubscriptionCancelled>("/subscriptions/cancel", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function getDonationStatus(ref: string, signal?: AbortSignal): Promise<DonationStatusView> {
  return request<DonationStatusView>(`/donations/${encodeURIComponent(ref)}/status`, { signal });
}
