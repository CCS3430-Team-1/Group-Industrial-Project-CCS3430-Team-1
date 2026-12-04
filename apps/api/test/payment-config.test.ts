import { describe, expect, it } from "vitest";
import { createPaymentProvider, describePaymentConfig, loadPaymentConfig } from "../src/providers/index.js";
import { StubPaymentProvider } from "../src/providers/stub/stub-provider.js";
import { VivaPaymentProvider } from "../src/providers/viva/viva-provider.js";

const vivaEnv = {
  PAYMENT_PROVIDER: "viva",
  VIVA_CLIENT_ID: "client-id",
  VIVA_CLIENT_SECRET: "client-secret",
  VIVA_SOURCE_CODE: "1234",
  VIVA_MERCHANT_ID: "merchant-id",
  VIVA_API_KEY: "api-key",
};

describe("loadPaymentConfig", () => {
  it("uses the stub in development when nothing is set", () => {
    expect(loadPaymentConfig({}, false)).toEqual({
      provider: "stub",
      stubCheckoutUrl: "http://localhost:5173/donation/result",
    });
  });

  it("reads the Viva settings, in demo (test) mode by default", () => {
    const config = loadPaymentConfig(vivaEnv, false);
    expect(config).toEqual({
      provider: "viva",
      viva: {
        environment: "demo",
        clientId: "client-id",
        clientSecret: "client-secret",
        sourceCode: "1234",
        merchantId: "merchant-id",
        apiKey: "api-key",
      },
    });
    expect(describePaymentConfig(config)).toBe("Payments: Viva (demo, test mode).");
    expect(describePaymentConfig(config)).not.toContain("client-secret");
    expect(describePaymentConfig(config)).not.toContain("api-key");
  });

  it("accepts the live environment", () => {
    expect(loadPaymentConfig({ ...vivaEnv, VIVA_ENV: "live" }, true)).toMatchObject({ viva: { environment: "live" } });
  });

  it("defaults to Viva in production and refuses the stub there", () => {
    expect(() => loadPaymentConfig({}, true)).toThrow(
      "PAYMENT_PROVIDER=viva needs VIVA_CLIENT_ID, VIVA_CLIENT_SECRET, VIVA_SOURCE_CODE, VIVA_MERCHANT_ID, VIVA_API_KEY.",
    );
    expect(() => loadPaymentConfig({ PAYMENT_PROVIDER: "stub" }, true)).toThrow("development-only");
  });

  it("names missing or blank Viva settings", () => {
    expect(() => loadPaymentConfig({ ...vivaEnv, VIVA_SOURCE_CODE: " " }, false)).toThrow("needs VIVA_SOURCE_CODE.");
    expect(() => loadPaymentConfig({ ...vivaEnv, VIVA_API_KEY: "" }, false)).toThrow("needs VIVA_API_KEY.");
  });

  it("rejects unknown providers and environments", () => {
    expect(() => loadPaymentConfig({ PAYMENT_PROVIDER: "stripe" }, false)).toThrow("PAYMENT_PROVIDER must be one of viva, stub.");
    expect(() => loadPaymentConfig({ ...vivaEnv, VIVA_ENV: "test" }, false)).toThrow("VIVA_ENV must be one of demo, live.");
  });
});

describe("createPaymentProvider", () => {
  it("builds the configured provider", () => {
    expect(createPaymentProvider(loadPaymentConfig(vivaEnv, false))).toBeInstanceOf(VivaPaymentProvider);
    expect(createPaymentProvider(loadPaymentConfig({}, false))).toBeInstanceOf(StubPaymentProvider);
  });
});

describe("StubPaymentProvider", () => {
  it("sends the browser to the result page with the ref and a Viva-style order code", async () => {
    const order = await new StubPaymentProvider("http://localhost:5173/donation/result").createOrder({
      ref: "d_testref000001",
      amountCents: 2000,
      type: "ONE_OFF",
      fullName: "Maria Papadopoulou",
      email: "maria@example.com",
      locale: "en",
    });

    expect(order.orderCode).toMatch(/^[1-9][0-9]{15}$/);
    const url = new URL(order.checkoutUrl);
    expect(url.origin + url.pathname).toBe("http://localhost:5173/donation/result");
    expect(url.searchParams.get("ref")).toBe("d_testref000001");
    expect(url.searchParams.get("s")).toBe(order.orderCode);
  });

  it("knows its own orders as stub-<orderCode>-paid and -failed transactions", async () => {
    const stub = new StubPaymentProvider("http://localhost:5173/donation/result");
    const order = await stub.createOrder({
      ref: "d_testref000001",
      amountCents: 2000,
      type: "MONTHLY",
      fullName: "Maria Papadopoulou",
      email: "maria@example.com",
      locale: "en",
    });

    expect(await stub.getTransaction(`stub-${order.orderCode}-paid`)).toEqual({
      transactionId: `stub-${order.orderCode}-paid`,
      orderCode: order.orderCode,
      amountCents: 2000,
      currency: "EUR",
      status: "PAID",
      merchantReference: "d_testref000001",
    });
    expect(await stub.getTransaction(`stub-${order.orderCode}-failed`)).toMatchObject({ status: "FAILED" });
    expect(await stub.getTransaction("stub-1111111111111111-paid")).toBeNull();
    expect(await stub.getTransaction("6e4a55d3-7d96-4311-9149-eb07016fc35f")).toBeNull();
    expect(await stub.chargeRecurring({ initialTransactionId: "x", amountCents: 2000, ref: "d_r", locale: "en" })).toMatchObject({
      outcome: "PAID",
    });
    expect(await stub.webhookVerificationKey()).toBe("stub-webhook-key");
  });
});
