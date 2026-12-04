import { vi } from "vitest";
import type { PageContent } from "../api/client";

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

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

/**
 * Replaces fetch: GET /content answers with `pageContent` unless `handlers`
 * says otherwise. Returns the mock so tests can read the calls.
 */
export function mockApi(handlers: { content?: Handler; donations?: Handler } = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/v1/content")) return (handlers.content ?? (() => json(pageContent)))(url, init);
    if (url === "/api/v1/donations" && handlers.donations) return handlers.donations(url, init);
    return json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
