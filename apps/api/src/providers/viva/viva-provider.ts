import type { Locale } from "../../modules/donations/donation.types.js";
import type { CheckoutOrder, CheckoutRequest, PaymentProvider } from "../payment-provider.js";
import { VIVA_ENDPOINTS, type VivaConfig, type VivaEndpoints } from "./viva-config.js";

/**
 * Viva Smart Checkout (ADR 0001, section 3). This folder is the only place
 * that knows about Viva; the rest of the API talks to `PaymentProvider`.
 *
 * The API only creates the payment order. The donor types their card (or
 * picks Apple Pay, Google Pay or IRIS) on Viva's own page, so no card data
 * ever reaches our servers, and nothing here logs request or response bodies.
 */

/** Text the donor sees on the Viva page and on their bank statement. */
const CUSTOMER_TEXT: Record<Locale, Record<CheckoutRequest["type"], string>> = {
  en: { ONE_OFF: "Donation to WE LEAD", MONTHLY: "Monthly donation to WE LEAD" },
  el: { ONE_OFF: "Δωρεά στο WE LEAD", MONTHLY: "Μηνιαία δωρεά στο WE LEAD" },
};

/** Language of the Viva checkout page. */
const REQUEST_LANG: Record<Locale, string> = { en: "en-GB", el: "el-GR" };

/** Renew the access token this long before Viva says it expires. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;

/** A Viva call failed. The message holds only status and Viva's error code, never personal data. */
export class VivaApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "VivaApiError";
  }
}

export interface VivaProviderOptions {
  /** Replaced in tests. */
  fetch?: typeof fetch;
  now?: () => number;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

export class VivaPaymentProvider implements PaymentProvider {
  private readonly endpoints: VivaEndpoints;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private token: CachedToken | null = null;
  private pendingToken: Promise<string> | null = null;

  constructor(
    private readonly config: VivaConfig,
    options: VivaProviderOptions = {},
  ) {
    this.endpoints = VIVA_ENDPOINTS[config.environment];
    this.fetch = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? Date.now;
  }

  /**
   * Creates a Smart Checkout order. MONTHLY orders allow recurring charges,
   * so the renewal job (T12) can charge later months from the first transaction.
   */
  async createOrder(request: CheckoutRequest): Promise<CheckoutOrder> {
    const body = JSON.stringify({
      amount: request.amountCents,
      sourceCode: this.config.sourceCode,
      // Our reference, shown in the Viva dashboard and sent back in webhooks.
      merchantTrns: request.ref,
      customerTrns: CUSTOMER_TEXT[request.locale][request.type],
      customer: {
        email: request.email,
        fullName: request.fullName,
        requestLang: REQUEST_LANG[request.locale],
      },
      allowRecurring: request.type === "MONTHLY",
      // Donations are paid in full, never in instalments.
      maxInstallments: 0,
    });

    const res = await this.authorizedPost(`${this.endpoints.api}/checkout/v2/orders`, body);
    const text = await res.text();
    if (!res.ok) throw vivaError("Creating the Viva order", res, text);

    const orderCode = readOrderCode(text);
    if (!orderCode) throw new VivaApiError("Viva created an order but returned no order code.", res.status);

    const checkoutUrl = new URL(this.endpoints.checkout);
    checkoutUrl.searchParams.set("ref", orderCode);
    return { orderCode, checkoutUrl: checkoutUrl.toString() };
  }

  /** POSTs JSON with a bearer token; on 401 gets a fresh token and tries once more. */
  private async authorizedPost(url: string, body: string): Promise<Response> {
    const send = async (token: string) =>
      this.fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

    const res = await send(await this.accessToken());
    if (res.status !== 401) return res;

    this.token = null;
    return send(await this.accessToken());
  }

  /** OAuth2 client-credentials token, cached until shortly before it expires. */
  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) return this.token.value;
    // Concurrent donations share one token request.
    this.pendingToken ??= this.requestToken().finally(() => {
      this.pendingToken = null;
    });
    return this.pendingToken;
  }

  private async requestToken(): Promise<string> {
    const credentials = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64");
    const res = await this.fetch(this.endpoints.token, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw vivaError("Getting a Viva access token", res, text);

    const data = parseJson(text) as { access_token?: unknown; expires_in?: unknown } | undefined;
    if (typeof data?.access_token !== "string" || !data.access_token) {
      throw new VivaApiError("Viva returned no access token.", res.status);
    }
    const expiresInMs = (typeof data.expires_in === "number" ? data.expires_in : 0) * 1000;
    this.token = { value: data.access_token, expiresAt: this.now() + expiresInMs - TOKEN_EXPIRY_MARGIN_MS };
    return data.access_token;
  }
}

/**
 * Reads `orderCode` from the raw response. Viva sends it as a 16-digit JSON
 * number, which can be larger than JavaScript's safe integers, so it is
 * taken from the text instead of from `JSON.parse`.
 */
export function readOrderCode(responseText: string): string | null {
  return /"orderCode"\s*:\s*"?(\d{10,20})"?/.exec(responseText)?.[1] ?? null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Builds an error from a Viva reply, keeping only fields that help support (no request data). */
function vivaError(action: string, res: Response, text: string): VivaApiError {
  const data = parseJson(text) as { errorCode?: unknown; errorText?: unknown; error?: unknown; correlationId?: unknown } | undefined;
  const parts = [`${action} failed with HTTP ${res.status}`];
  const code = data?.errorCode ?? data?.error;
  if (code !== undefined && code !== null && code !== "") parts.push(`code ${String(code)}`);
  if (typeof data?.errorText === "string" && data.errorText) parts.push(data.errorText.slice(0, 200));
  if (typeof data?.correlationId === "string") parts.push(`correlation ${data.correlationId}`);
  return new VivaApiError(`${parts.join(", ")}.`, res.status);
}
