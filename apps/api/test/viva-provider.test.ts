import { describe, expect, it } from "vitest";
import { ChargeNotSentError, type CheckoutRequest } from "../src/providers/payment-provider.js";
import type { VivaConfig } from "../src/providers/viva/viva-config.js";
import { readOrderCode, VivaApiError, VivaPaymentProvider } from "../src/providers/viva/viva-provider.js";

const config: VivaConfig = {
  environment: "demo",
  clientId: "client-id",
  clientSecret: "client-secret",
  sourceCode: "1234",
  merchantId: "merchant-id",
  apiKey: "api-key",
};

const merchantAuth = `Basic ${Buffer.from("merchant-id:api-key").toString("base64")}`;

const oneOff: CheckoutRequest = {
  ref: "d_testref000001",
  amountCents: 2000,
  type: "ONE_OFF",
  fullName: "Maria Papadopoulou",
  email: "maria@example.com",
  locale: "en",
};

interface Call {
  url: string;
  init: RequestInit;
}

type Reply = { status: number; body: string } | Error;

/** fetch stand-in that records calls and answers from a queue of replies. */
function fakeFetch(replies: Reply[]) {
  const calls: Call[] = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const reply = replies.shift();
    if (!reply) throw new Error(`Unexpected request to ${String(url)}`);
    if (reply instanceof Error) throw reply;
    return new Response(reply.body, { status: reply.status, headers: { "Content-Type": "application/json" } });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const tokenReply = (token = "token-1", expiresIn = 3600): Reply => ({
  status: 200,
  body: JSON.stringify({ access_token: token, expires_in: expiresIn, token_type: "Bearer" }),
});

// Raw JSON, as Viva sends it: a 16-digit number above Number.MAX_SAFE_INTEGER.
const orderReply = (orderCode = "9876543210987654"): Reply => ({ status: 200, body: `{"orderCode":${orderCode}}` });

const jsonBody = (call: Call | undefined) => JSON.parse(String(call?.init.body));
const header = (call: Call | undefined, name: string) => new Headers(call?.init.headers).get(name);

describe("VivaPaymentProvider.createOrder", () => {
  it("gets a token, creates a one-off order and returns the demo checkout URL", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), orderReply()]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const order = await provider.createOrder(oneOff);

    expect(order).toEqual({
      orderCode: "9876543210987654",
      checkoutUrl: "https://demo.vivapayments.com/web/checkout?ref=9876543210987654",
    });

    expect(calls[0]?.url).toBe("https://demo-accounts.vivapayments.com/connect/token");
    expect(calls[0]?.init.method).toBe("POST");
    expect(header(calls[0], "Authorization")).toBe(`Basic ${Buffer.from("client-id:client-secret").toString("base64")}`);
    expect(calls[0]?.init.body).toBe("grant_type=client_credentials");

    expect(calls[1]?.url).toBe("https://demo-api.vivapayments.com/checkout/v2/orders");
    expect(header(calls[1], "Authorization")).toBe("Bearer token-1");
    expect(jsonBody(calls[1])).toEqual({
      amount: 2000,
      sourceCode: "1234",
      merchantTrns: "d_testref000001",
      customerTrns: "Donation to WE LEAD",
      customer: { email: "maria@example.com", fullName: "Maria Papadopoulou", requestLang: "en-GB" },
      allowRecurring: false,
      maxInstallments: 0,
    });
  });

  it("allows recurring charges for a monthly donation, in Greek", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), orderReply()]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await provider.createOrder({ ...oneOff, type: "MONTHLY", locale: "el" });

    expect(jsonBody(calls[1])).toMatchObject({
      allowRecurring: true,
      customerTrns: "Μηνιαία δωρεά στο WE LEAD",
      customer: { requestLang: "el-GR" },
    });
  });

  it("uses the live hosts when VIVA_ENV is live", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), orderReply()]);
    const provider = new VivaPaymentProvider({ ...config, environment: "live" }, { fetch });

    const order = await provider.createOrder(oneOff);

    expect(calls.map((c) => c.url)).toEqual([
      "https://accounts.vivapayments.com/connect/token",
      "https://api.vivapayments.com/checkout/v2/orders",
    ]);
    expect(order.checkoutUrl).toBe("https://www.vivapayments.com/web/checkout?ref=9876543210987654");
  });

  it("reuses the token until shortly before it expires", async () => {
    let now = 1_000_000;
    const { fetch, calls } = fakeFetch([
      tokenReply("token-1", 3600),
      orderReply("1111111111111111"),
      orderReply("2222222222222222"),
      tokenReply("token-2", 3600),
      orderReply("3333333333333333"),
    ]);
    const provider = new VivaPaymentProvider(config, { fetch, now: () => now });

    await provider.createOrder(oneOff);
    now += 3_500_000; // 58 min 20 s later: before the 1-hour expiry minus the 1-minute margin
    await provider.createOrder(oneOff);
    now += 60_000; // 59 min 20 s: inside the margin, so a new token
    await provider.createOrder(oneOff);

    expect(calls.map((c) => header(c, "Authorization"))).toEqual([
      expect.stringMatching(/^Basic /),
      "Bearer token-1",
      "Bearer token-1",
      expect.stringMatching(/^Basic /),
      "Bearer token-2",
    ]);
  });

  it("shares one token request between concurrent donations", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), orderReply("1111111111111111"), orderReply("2222222222222222")]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const orders = await Promise.all([provider.createOrder(oneOff), provider.createOrder(oneOff)]);

    expect(orders.map((o) => o.orderCode).sort()).toEqual(["1111111111111111", "2222222222222222"]);
    expect(calls.filter((c) => c.url.endsWith("/connect/token"))).toHaveLength(1);
  });

  it("gets a new token and retries once when Viva rejects the token", async () => {
    const { fetch, calls } = fakeFetch([tokenReply("old"), { status: 401, body: "" }, tokenReply("new"), orderReply()]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const order = await provider.createOrder(oneOff);

    expect(order.orderCode).toBe("9876543210987654");
    expect(calls.map((c) => header(c, "Authorization")?.split(" ")[1])).toEqual([
      expect.any(String),
      "old",
      expect.any(String),
      "new",
    ]);
  });

  it("fails with Viva's error code but without the donor's details", async () => {
    const { fetch } = fakeFetch([
      tokenReply(),
      {
        status: 400,
        body: JSON.stringify({ errorCode: 403, errorText: "Invalid source code", correlationId: "c-123", success: false }),
      },
    ]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const error = await provider.createOrder(oneOff).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(VivaApiError);
    expect((error as VivaApiError).status).toBe(400);
    expect((error as Error).message).toBe(
      "Creating the Viva order failed with HTTP 400, code 403, Invalid source code, correlation c-123.",
    );
    for (const secret of ["maria@example.com", "Maria Papadopoulou", "client-secret", "token-1"]) {
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it("fails when the credentials are refused", async () => {
    const { fetch } = fakeFetch([{ status: 400, body: JSON.stringify({ error: "invalid_client" }) }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await expect(provider.createOrder(oneOff)).rejects.toThrow(
      "Getting a Viva access token failed with HTTP 400, code invalid_client.",
    );
  });

  it("fails when Viva answers without an order code", async () => {
    const { fetch } = fakeFetch([tokenReply(), { status: 200, body: "{}" }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await expect(provider.createOrder(oneOff)).rejects.toThrow("returned no order code");
  });

  it("passes network errors on, so the API answers 502", async () => {
    const { fetch } = fakeFetch([new TypeError("fetch failed")]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await expect(provider.createOrder(oneOff)).rejects.toThrow("fetch failed");
  });
});

describe("readOrderCode", () => {
  it("keeps every digit of a code larger than JavaScript's safe integers", () => {
    expect(readOrderCode('{"orderCode":9876543210987654}')).toBe("9876543210987654");
    expect(Number.isSafeInteger(9876543210987654)).toBe(false);
  });

  it("accepts a quoted code and whitespace", () => {
    expect(readOrderCode('{ "orderCode" : "1234567890123456" }')).toBe("1234567890123456");
  });

  it("returns null without a code", () => {
    expect(readOrderCode("{}")).toBeNull();
    expect(readOrderCode('{"orderCode":null}')).toBeNull();
  });
});

describe("VivaPaymentProvider.webhookVerificationKey", () => {
  it("gets the key with the merchant ID and API key, once", async () => {
    const { fetch, calls } = fakeFetch([{ status: 200, body: '{"Key":"B3248222FDCD1885AEAFE51CCC1B5607F00903F6"}' }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.webhookVerificationKey()).toBe("B3248222FDCD1885AEAFE51CCC1B5607F00903F6");
    expect(await provider.webhookVerificationKey()).toBe("B3248222FDCD1885AEAFE51CCC1B5607F00903F6");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://demo.vivapayments.com/api/messages/config/token");
    expect(calls[0]?.init.method).toBe("GET");
    expect(header(calls[0], "Authorization")).toBe(merchantAuth);
  });

  it("uses the live host and fails without a key", async () => {
    const { fetch, calls } = fakeFetch([{ status: 200, body: "{}" }]);
    const provider = new VivaPaymentProvider({ ...config, environment: "live" }, { fetch });

    await expect(provider.webhookVerificationKey()).rejects.toThrow("Viva returned no webhook key.");
    expect(calls[0]?.url).toBe("https://www.vivapayments.com/api/messages/config/token");
  });
});

describe("VivaPaymentProvider.getTransaction", () => {
  const transactionId = "6e4a55d3-7d96-4311-9149-eb07016fc35f";
  // As Viva sends it: order code as a raw 16-digit number, amount in euros.
  const transactionReply = (fields: Record<string, unknown> = {}): Reply => ({
    status: 200,
    body: JSON.stringify({
      email: "maria@example.com",
      amount: 20.0,
      statusId: "F",
      fullName: "Maria Papadopoulou",
      currencyCode: "978",
      merchantTrns: "d_testref000001",
      cardNumber: "414747XXXXXX0133",
      ...fields,
    }).replace(/^\{/, '{"orderCode":9876543210987654,'),
  });

  it("fetches the transaction with the bearer token and keeps every digit of the order code", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), transactionReply()]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.getTransaction(transactionId)).toEqual({
      transactionId,
      orderCode: "9876543210987654",
      amountCents: 2000,
      currency: "EUR",
      status: "PAID",
      merchantReference: "d_testref000001",
    });
    expect(calls[1]?.url).toBe(`https://demo-api.vivapayments.com/checkout/v2/transactions/${transactionId}`);
    expect(calls[1]?.init.method).toBe("GET");
    expect(header(calls[1], "Authorization")).toBe("Bearer token-1");
  });

  it("maps Viva status ids and rounds euro amounts to cents", async () => {
    const { fetch } = fakeFetch([
      tokenReply(),
      transactionReply({ statusId: "E", amount: 19.99 }),
      transactionReply({ statusId: "R", merchantTrns: "" }),
    ]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.getTransaction(transactionId)).toMatchObject({ status: "FAILED", amountCents: 1999 });
    expect(await provider.getTransaction(transactionId)).toMatchObject({ status: "OTHER", merchantReference: null });
  });

  it("returns null when Viva has no such transaction", async () => {
    const { fetch } = fakeFetch([tokenReply(), { status: 404, body: "" }, { status: 400, body: "{}" }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.getTransaction(transactionId)).toBeNull();
    expect(await provider.getTransaction("not-a-guid")).toBeNull();
  });

  it("throws when Viva is down, so the webhook is retried", async () => {
    const { fetch } = fakeFetch([tokenReply(), { status: 503, body: "" }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await expect(provider.getTransaction(transactionId)).rejects.toThrow("Getting the Viva transaction failed with HTTP 503.");
  });

  it("escapes the transaction id in the URL", async () => {
    const { fetch, calls } = fakeFetch([tokenReply(), { status: 404, body: "" }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    await provider.getTransaction("../orders?x=1");
    expect(calls[1]?.url).toBe("https://demo-api.vivapayments.com/checkout/v2/transactions/..%2Forders%3Fx%3D1");
  });
});

describe("VivaPaymentProvider.chargeRecurring", () => {
  const initialTransactionId = "6e4a55d3-7d96-4311-9149-eb07016fc35f";
  const request = { initialTransactionId, amountCents: 2000, ref: "d_renewal00000001", locale: "el" as const };

  it("charges from the first transaction with the merchant credentials", async () => {
    const { fetch, calls } = fakeFetch([
      {
        status: 200,
        body: JSON.stringify({
          Emv: null,
          Amount: 20.0,
          StatusId: "F",
          TransactionId: "183ec928-bad1-4edb-a9fe-762c8b3f3887",
          ErrorCode: 0,
          ErrorText: null,
          Success: true,
        }),
      },
    ]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.chargeRecurring(request)).toEqual({
      outcome: "PAID",
      transactionId: "183ec928-bad1-4edb-a9fe-762c8b3f3887",
    });
    expect(calls[0]?.url).toBe(`https://demo.vivapayments.com/api/transactions/${initialTransactionId}`);
    expect(calls[0]?.init.method).toBe("POST");
    expect(header(calls[0], "Authorization")).toBe(merchantAuth);
    expect(jsonBody(calls[0])).toEqual({
      amount: 2000,
      sourceCode: "1234",
      merchantTrns: "d_renewal00000001",
      customerTrns: "Μηνιαία δωρεά στο WE LEAD",
    });
  });

  it("reports a refusal with Viva's reason", async () => {
    const { fetch } = fakeFetch([
      {
        status: 200,
        body: JSON.stringify({ StatusId: "E", TransactionId: "8d31eed6-bd43-4d93-b146-6e857d09c88d", ErrorCode: 10051, ErrorText: "Insufficient funds", Success: false }),
      },
      { status: 403, body: JSON.stringify({ ErrorCode: 403, ErrorText: "Card expired", Success: false }) },
    ]);
    const provider = new VivaPaymentProvider(config, { fetch });

    expect(await provider.chargeRecurring(request)).toEqual({
      outcome: "DECLINED",
      transactionId: "8d31eed6-bd43-4d93-b146-6e857d09c88d",
      reason: "Charging a monthly donation failed with HTTP 200, code 10051, Insufficient funds, status E.",
    });
    expect(await provider.chargeRecurring(request)).toMatchObject({ outcome: "DECLINED", transactionId: null });
  });

  it("says nothing was sent when the credentials are refused", async () => {
    const { fetch } = fakeFetch([{ status: 401, body: "" }]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const error = await provider.chargeRecurring(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChargeNotSentError);
    expect((error as Error).message).not.toContain("api-key");
  });

  it("throws when the outcome is unknown", async () => {
    const { fetch } = fakeFetch([{ status: 502, body: "" }, new TypeError("fetch failed")]);
    const provider = new VivaPaymentProvider(config, { fetch });

    const first = await provider.chargeRecurring(request).catch((e: unknown) => e);
    expect(first).toBeInstanceOf(VivaApiError);
    expect(first).not.toBeInstanceOf(ChargeNotSentError);
    await expect(provider.chargeRecurring(request)).rejects.toThrow("fetch failed");
  });
});
