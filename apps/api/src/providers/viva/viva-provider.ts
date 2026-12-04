import type { Locale } from "../../modules/donations/donation.types.js";
import {
  ChargeNotSentError,
  type CheckoutOrder,
  type CheckoutRequest,
  type PaymentNotification,
  type PaymentProvider,
  type ProviderTransaction,
  type RecurringChargeRequest,
  type RecurringChargeResult,
} from "../payment-provider.js";
import { VIVA_ENDPOINTS, type VivaConfig, type VivaEndpoints } from "./viva-config.js";
import { parseVivaNotification } from "./viva-webhook.js";

/**
 * Viva Smart Checkout (ADR 0001, section 3). This folder is the only place
 * that knows about Viva; the rest of the API talks to `PaymentProvider`.
 *
 * The API only creates the payment order. The donor types their card (or
 * picks Apple Pay, Google Pay or IRIS) on Viva's own page, so no card data
 * ever reaches our servers, and nothing here logs request or response bodies.
 *
 * Viva's webhooks are not signed. The API checks each one by fetching the
 * transaction from Viva (`getTransaction`), which only works with our own
 * credentials, so a forged notification changes nothing.
 */

/** Text the donor sees on the Viva page and on their bank statement. */
const CUSTOMER_TEXT: Record<Locale, Record<CheckoutRequest["type"], string>> = {
  en: { ONE_OFF: "Donation to WE LEAD", MONTHLY: "Monthly donation to WE LEAD" },
  el: { ONE_OFF: "Δωρεά στο WE LEAD", MONTHLY: "Μηνιαία δωρεά στο WE LEAD" },
};

/** Viva `StatusId` values (Viva developer docs, response codes). */
const VIVA_STATUS_PAID = "F";
const VIVA_STATUS_FAILED = "E";

/** ISO 4217 numeric code Viva uses for euros. */
const VIVA_CURRENCIES: Record<string, string> = { "978": "EUR" };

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
  private webhookKey: string | null = null;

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
   * so the renewal job can charge later months from the first transaction.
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

    const res = await this.authorizedRequest("POST", `${this.endpoints.api}/checkout/v2/orders`, body);
    const text = await res.text();
    if (!res.ok) throw vivaError("Creating the Viva order", res, text);

    const orderCode = readOrderCode(text);
    if (!orderCode) throw new VivaApiError("Viva created an order but returned no order code.", res.status);

    const checkoutUrl = new URL(this.endpoints.checkout);
    checkoutUrl.searchParams.set("ref", orderCode);
    return { orderCode, checkoutUrl: checkoutUrl.toString() };
  }

  parseNotification(body: unknown, rawBody: string | undefined): PaymentNotification {
    return parseVivaNotification(body, rawBody);
  }

  /**
   * The key Viva expects back when it checks the webhook URL. It belongs to
   * the merchant account and does not change, so it is fetched once.
   */
  async webhookVerificationKey(): Promise<string> {
    if (this.webhookKey) return this.webhookKey;

    const res = await this.fetch(`${this.endpoints.legacyApi}/api/messages/config/token`, {
      method: "GET",
      headers: { Authorization: this.merchantAuthorization() },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw vivaError("Getting the Viva webhook key", res, text);

    const key = (parseJson(text) as { Key?: unknown } | undefined)?.Key;
    if (typeof key !== "string" || !key) throw new VivaApiError("Viva returned no webhook key.", res.status);
    this.webhookKey = key;
    return key;
  }

  /** Smart Checkout "Retrieve transaction". Viva answers 404 (or 400 for a malformed id) when it has no such transaction. */
  async getTransaction(transactionId: string): Promise<ProviderTransaction | null> {
    const url = `${this.endpoints.api}/checkout/v2/transactions/${encodeURIComponent(transactionId)}`;
    const res = await this.authorizedRequest("GET", url);
    const text = await res.text();
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw vivaError("Getting the Viva transaction", res, text);

    const data = parseJson(text) as
      | { amount?: unknown; statusId?: unknown; currencyCode?: unknown; merchantTrns?: unknown }
      | undefined;
    const orderCode = readOrderCode(text);
    if (!data || !orderCode || typeof data.amount !== "number") {
      throw new VivaApiError("Viva returned a transaction without order code or amount.", res.status);
    }

    return {
      transactionId,
      orderCode,
      // Viva reports the amount in euros.
      amountCents: Math.round(data.amount * 100),
      currency: VIVA_CURRENCIES[String(data.currencyCode)] ?? String(data.currencyCode ?? ""),
      status: data.statusId === VIVA_STATUS_PAID ? "PAID" : data.statusId === VIVA_STATUS_FAILED ? "FAILED" : "OTHER",
      merchantReference: typeof data.merchantTrns === "string" && data.merchantTrns ? data.merchantTrns : null,
    };
  }

  /**
   * Charges a monthly donation again from its first transaction ("Create a
   * recurring payment" in Viva's docs: needs "Allow recurring payments" in
   * Settings > API Access). Viva answers HTTP 200 with StatusId F when the
   * money was taken; any other StatusId or a 4xx is a refusal. A 401 means our
   * credentials were refused before anything was attempted. Timeouts, network
   * errors and 5xx leave the outcome unknown, so they are thrown.
   */
  async chargeRecurring(request: RecurringChargeRequest): Promise<RecurringChargeResult> {
    const url = `${this.endpoints.legacyApi}/api/transactions/${encodeURIComponent(request.initialTransactionId)}`;
    const res = await this.fetch(url, {
      method: "POST",
      headers: { Authorization: this.merchantAuthorization(), "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: request.amountCents,
        sourceCode: this.config.sourceCode,
        merchantTrns: request.ref,
        customerTrns: CUSTOMER_TEXT[request.locale].MONTHLY,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();

    if (res.status === 401) {
      throw new ChargeNotSentError(vivaError("Charging a monthly donation", res, text).message);
    }
    if (res.status >= 500 || res.status < 200 || (res.status >= 300 && res.status < 400)) {
      throw vivaError("Charging a monthly donation", res, text);
    }

    const data = parseJson(text) as { TransactionId?: unknown; StatusId?: unknown } | undefined;
    const transactionId = typeof data?.TransactionId === "string" && data.TransactionId ? data.TransactionId : null;
    if (res.ok && data?.StatusId === VIVA_STATUS_PAID && transactionId) {
      return { outcome: "PAID", transactionId };
    }
    return { outcome: "DECLINED", transactionId, reason: vivaError("Charging a monthly donation", res, text).message };
  }

  private merchantAuthorization(): string {
    return `Basic ${Buffer.from(`${this.config.merchantId}:${this.config.apiKey}`).toString("base64")}`;
  }

  /** Sends a request with a bearer token; on 401 gets a fresh token and tries once more. */
  private async authorizedRequest(method: "GET" | "POST", url: string, body?: string): Promise<Response> {
    const send = async (token: string) =>
      this.fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body }),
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

/**
 * Builds an error from a Viva reply, keeping only fields that help support (no
 * request data). The Smart Checkout API uses camelCase field names, the older
 * API PascalCase.
 */
function vivaError(action: string, res: Response, text: string): VivaApiError {
  const data = parseJson(text) as Record<string, unknown> | undefined;
  const field = (name: string) => data?.[name] ?? data?.[name.charAt(0).toUpperCase() + name.slice(1)];
  const parts = [`${action} failed with HTTP ${res.status}`];
  const code = field("errorCode") ?? field("error");
  if (code !== undefined && code !== null && code !== "" && code !== 0) parts.push(`code ${String(code)}`);
  const errorText = field("errorText");
  if (typeof errorText === "string" && errorText) parts.push(errorText.slice(0, 200));
  const statusId = field("statusId");
  if (typeof statusId === "string" && statusId) parts.push(`status ${statusId}`);
  const correlationId = field("correlationId");
  if (typeof correlationId === "string") parts.push(`correlation ${correlationId}`);
  return new VivaApiError(`${parts.join(", ")}.`, res.status);
}
