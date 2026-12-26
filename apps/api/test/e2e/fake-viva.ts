import { randomUUID } from "node:crypto";
import { VIVA_ENDPOINTS } from "../../src/providers/viva/viva-config.js";
import { vivaEventText } from "../helpers/viva-events.js";

interface Order {
  amountCents: number;
  merchantTrns: string;
  allowRecurring: boolean;
  /** Language of the checkout page, e.g. el-GR. */
  requestLang: string;
}

/**
 * Viva's demo API, in memory, behind the API's own `fetch`. The API runs its
 * real Viva code against it: token, order, webhook, and fetching the
 * transaction that a webhook names.
 */
export class FakeViva {
  readonly orders = new Map<string, Order>();
  private readonly transactions = new Map<string, { orderCode: string; statusId: "F" | "E" }>();
  // 16 digits and larger than JavaScript's safe integers, like the real ones.
  private nextOrder = 9_100_000_000_000_001n;

  constructor(private readonly webhookUrl: string) {}

  /** Replaces the global `fetch` for Viva's addresses. Everything else goes through. */
  install(): void {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      return url.hostname.endsWith("vivapayments.com") ? this.answer(url, init) : realFetch(input, init);
    };
  }

  /** What Viva does when a donor pays, or their card is refused: a transaction, then a webhook. */
  async finish(orderCode: string, outcome: "paid" | "declined"): Promise<number> {
    const order = this.orders.get(orderCode);
    if (!order) throw new Error(`No order ${orderCode}.`);
    const transactionId = randomUUID();
    const paid = outcome === "paid";
    this.transactions.set(transactionId, { orderCode, statusId: paid ? "F" : "E" });
    const res = await fetch(this.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: vivaEventText(paid ? 1796 : 1798, transactionId, orderCode, {
        Amount: order.amountCents / 100,
        MerchantTrns: order.merchantTrns,
      }),
    });
    return res.status;
  }

  private answer(url: URL, init?: RequestInit): Response {
    const { token, api } = VIVA_ENDPOINTS.demo;
    if (url.href === token) return Response.json({ access_token: "e2e-token", expires_in: 3600 });

    if (new Headers(init?.headers).get("Authorization") !== "Bearer e2e-token") return new Response("", { status: 401 });

    if (url.href === `${api}/checkout/v2/orders` && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as {
        amount: number;
        merchantTrns: string;
        allowRecurring: boolean;
        customer: { requestLang: string };
      };
      const orderCode = String(this.nextOrder++);
      this.orders.set(orderCode, {
        amountCents: body.amount,
        merchantTrns: body.merchantTrns,
        allowRecurring: body.allowRecurring,
        requestLang: body.customer.requestLang,
      });
      return rawJson(`{"orderCode":${orderCode}}`);
    }

    const id = url.href.startsWith(`${api}/checkout/v2/transactions/`) ? url.pathname.split("/").pop()! : "";
    const transaction = this.transactions.get(id);
    if (!transaction) return new Response("", { status: 404 });
    const order = this.orders.get(transaction.orderCode)!;
    return rawJson(
      `{"orderCode":${transaction.orderCode},"amount":${order.amountCents / 100},"statusId":"${transaction.statusId}",` +
        `"currencyCode":"978","merchantTrns":${JSON.stringify(order.merchantTrns)}}`,
    );
  }
}

/** Text, because JSON.stringify would round a 16-digit order code. */
const rawJson = (body: string) => new Response(body, { headers: { "Content-Type": "application/json" } });
