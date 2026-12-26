import { vi } from "vitest";
import type { DonationStatusView, PageContent } from "../api/client";

/** Content as seeded from #6. */
export const pageContent: PageContent = {
  locale: "en",
  whyDonate:
    "Thank you for being part of our mission.\n\nWith your donation, we can continue our efforts to inspire, educate, and support women.",
  impactNumbers: [
    { value: "3 in 4", label: "bootcamp graduates secured tech roles" },
    { value: "9,500+", label: "people in our online community" },
  ],
  iban: "GR0801406610661002002033847",
  accountHolder: "WE LEAD NON PROFIT CIVIL COMPANY",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** A donation as `GET /donations/{ref}/status` and `POST /payments/return` return it. */
export function donationStatus(overrides: Partial<DonationStatusView> = {}): DonationStatusView {
  return { ref: "d_8fK2xQ9mLp3T", status: "PENDING", type: "ONE_OFF", amountCents: 2000, currency: "EUR", ...overrides };
}

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

/**
 * Replaces fetch: GET /content answers with `pageContent` unless `handlers`
 * says otherwise. Returns the mock so tests can read the calls.
 */
export function mockApi(
  handlers: { content?: Handler; donations?: Handler; paymentReturn?: Handler; status?: Handler; cancel?: Handler } = {},
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/v1/content")) return (handlers.content ?? (() => json(pageContent)))(url, init);
    if (url === "/api/v1/donations" && handlers.donations) return handlers.donations(url, init);
    if (url === "/api/v1/payments/return" && handlers.paymentReturn) return handlers.paymentReturn(url, init);
    if (/^\/api\/v1\/donations\/[^/]+\/status$/.test(url) && handlers.status) return handlers.status(url, init);
    if (url === "/api/v1/subscriptions/cancel" && handlers.cancel) return handlers.cancel(url, init);
    return json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
