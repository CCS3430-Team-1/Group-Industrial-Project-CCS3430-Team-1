import { randomInt, randomUUID } from "node:crypto";
import type {
  CheckoutOrder,
  CheckoutRequest,
  PaymentNotification,
  PaymentProvider,
  ProviderTransaction,
  RecurringChargeRequest,
  RecurringChargeResult,
} from "../payment-provider.js";
import { parseVivaNotification } from "../viva/viva-webhook.js";

/** Stub transaction ids name the order and the result: `stub-<orderCode>-paid` or `stub-<orderCode>-failed`. */
const STUB_TRANSACTION = /^stub-(\d{10,20})-(paid|failed)$/;

/**
 * Development-only stand-in for working without Viva credentials (PAYMENT_PROVIDER=stub).
 * It makes no network call: it invents a 16-digit order code (the same form
 * as Viva's) and sends the browser straight to `checkoutUrl?ref=<ref>&s=<orderCode>`,
 * the same `s` parameter Viva adds to its return URLs, so the front end can
 * exercise the whole donate flow, including `POST /payments/return`, locally.
 *
 * Webhooks use Viva's format. The stub remembers the orders it created (until
 * the API restarts), and treats a transaction id `stub-<orderCode>-paid` or
 * `stub-<orderCode>-failed` as a real transaction for that order, so a
 * developer can mark a donation PAID or FAILED with one request (see the API
 * README). Monthly renewals always succeed.
 * The server refuses to start with this provider when NODE_ENV=production.
 */
export class StubPaymentProvider implements PaymentProvider {
  private readonly orders = new Map<string, { ref: string; amountCents: number }>();

  constructor(private readonly checkoutUrl: string) {}

  async createOrder(request: CheckoutRequest): Promise<CheckoutOrder> {
    const orderCode = String(randomInt(1, 10)) + Array.from({ length: 15 }, () => randomInt(0, 10)).join("");
    this.orders.set(orderCode, { ref: request.ref, amountCents: request.amountCents });
    const url = new URL(this.checkoutUrl);
    url.searchParams.set("ref", request.ref);
    url.searchParams.set("s", orderCode);
    return { orderCode, checkoutUrl: url.toString() };
  }

  parseNotification(body: unknown, rawBody: string | undefined): PaymentNotification {
    return parseVivaNotification(body, rawBody);
  }

  async webhookVerificationKey(): Promise<string> {
    return "stub-webhook-key";
  }

  async getTransaction(transactionId: string): Promise<ProviderTransaction | null> {
    const match = STUB_TRANSACTION.exec(transactionId);
    const order = match ? this.orders.get(match[1]!) : undefined;
    if (!match || !order) return null;
    return {
      transactionId,
      orderCode: match[1]!,
      amountCents: order.amountCents,
      currency: "EUR",
      status: match[2] === "paid" ? "PAID" : "FAILED",
      merchantReference: order.ref,
    };
  }

  async chargeRecurring(_request: RecurringChargeRequest): Promise<RecurringChargeResult> {
    return { outcome: "PAID", transactionId: `stub-renewal-${randomUUID()}` };
  }
}
