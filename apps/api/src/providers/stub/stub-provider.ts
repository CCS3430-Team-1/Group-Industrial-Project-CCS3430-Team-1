import { randomInt } from "node:crypto";
import type { CheckoutOrder, CheckoutRequest, PaymentProvider } from "../payment-provider.js";

/**
 * Development-only stand-in for working without Viva credentials (PAYMENT_PROVIDER=stub).
 * It makes no network call: it invents a 16-digit order code (the same form
 * as Viva's) and sends the browser straight to `checkoutUrl?ref=<ref>&s=<orderCode>`,
 * the same `s` parameter Viva adds to its return URLs, so the front end can
 * exercise the whole donate flow, including `POST /payments/return`, locally.
 * The server refuses to start with this provider when NODE_ENV=production.
 */
export class StubPaymentProvider implements PaymentProvider {
  constructor(private readonly checkoutUrl: string) {}

  async createOrder(request: CheckoutRequest): Promise<CheckoutOrder> {
    const orderCode = String(randomInt(1, 10)) + Array.from({ length: 15 }, () => randomInt(0, 10)).join("");
    const url = new URL(this.checkoutUrl);
    url.searchParams.set("ref", request.ref);
    url.searchParams.set("s", orderCode);
    return { orderCode, checkoutUrl: url.toString() };
  }
}
