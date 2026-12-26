import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { PrismaAdminRepository } from "../src/modules/admin/admin.repository.js";
import { AdminService } from "../src/modules/admin/admin.service.js";
import { ContentService } from "../src/modules/content/content.service.js";
import { PrismaDonationRepository } from "../src/modules/donations/donation.repository.js";
import { DonationService } from "../src/modules/donations/donation.service.js";
import { PaymentEventService } from "../src/modules/payments/payment-events.service.js";
import { PrismaPaymentRepository } from "../src/modules/payments/payment.repository.js";
import type { PaidDonation } from "../src/modules/payments/payment.types.js";
import { hashCancelToken } from "../src/modules/subscriptions/cancel-token.js";
import { PrismaReportRepository } from "../src/modules/reports/reports.repository.js";
import { ReportService } from "../src/modules/reports/reports.service.js";
import { SubscriptionService } from "../src/modules/subscriptions/subscription.service.js";
import { ChargeNotSentError, type ProviderTransaction } from "../src/providers/payment-provider.js";
import { testConfig } from "./helpers/auth.js";
import { FakePaymentProvider, InMemoryContentRepository } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";
import { vivaEventText } from "./helpers/viva-events.js";

/**
 * Webhooks, renewals and cancellation end to end: HTTP in, real PostgreSQL
 * (PGlite) underneath, a fake Viva on the other side.
 */

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.reset();
});

const noStaffUsers = { findByEmail: async () => null, findById: async () => null, recordLogin: async () => {} };

const PAID_ON = new Date("2026-01-31T10:00:00Z");

function setup() {
  const provider = new FakePaymentProvider();
  const repo = new PrismaPaymentRepository(db.prisma);
  const paid: PaidDonation[] = [];
  const clock = { now: PAID_ON };
  let refs = 0;
  const newRef = () => `d_lifecycle${String(++refs).padStart(6, "0")}`;
  const listener = (p: PaidDonation) => {
    paid.push(p);
  };
  const subscriptions = new SubscriptionService(repo, provider, listener, newRef);
  const app = createApp({
    config: testConfig,
    users: noStaffUsers,
    donations: new DonationService(new PrismaDonationRepository(db.prisma), provider, newRef),
    paymentEvents: new PaymentEventService(repo, provider, listener, () => clock.now),
    subscriptions,
    content: new ContentService(new InMemoryContentRepository()),
    admin: new AdminService(new PrismaAdminRepository(db.prisma)),
    reports: new ReportService(new PrismaReportRepository(db.prisma)),
    isDatabaseUp: async () => true,
  });

  /** Creates a donation through the API; the fake provider numbers the orders from 1234567890123456. */
  const donate = async (type: "ONE_OFF" | "MONTHLY" = "ONE_OFF", amountCents = 2000) => {
    const res = await request(app)
      .post("/api/v1/donations")
      .send({ amountCents, type, fullName: "Maria Papadopoulou", email: "maria@example.com", locale: "el" });
    expect(res.status).toBe(201);
    return { ref: res.body.ref as string, orderCode: String(1234567890123456n + BigInt(provider.requests.length - 1)) };
  };

  /** Makes the fake Viva know a transaction. */
  const vivaKnows = (transactionId: string, fields: Partial<ProviderTransaction> & { orderCode: string }) => {
    provider.transactions.set(transactionId, {
      transactionId,
      amountCents: 2000,
      currency: "EUR",
      status: "PAID",
      merchantReference: null,
      ...fields,
    });
  };

  const webhook = (eventTypeId: number, transactionId: string, orderCode: string) =>
    request(app)
      .post("/api/v1/webhooks/viva")
      .set("Content-Type", "application/json")
      .send(vivaEventText(eventTypeId, transactionId, orderCode));

  /** A donation paid through the webhook. */
  const paidDonation = async (type: "ONE_OFF" | "MONTHLY" = "ONE_OFF") => {
    const { ref, orderCode } = await donate(type);
    const transactionId = `aaaaaaaa-0000-4000-8000-${orderCode.slice(-12)}`;
    vivaKnows(transactionId, { orderCode, merchantReference: ref });
    expect((await webhook(1796, transactionId, orderCode)).status).toBe(200);
    return { ref, orderCode, transactionId };
  };

  return { app, provider, repo, paid, clock, subscriptions, donate, vivaKnows, webhook, paidDonation };
}

const donationByRef = (ref: string) =>
  db.prisma.donation.findUniqueOrThrow({ where: { publicRef: ref }, include: { paymentEvents: true } });
const onlySubscription = () => db.prisma.subscription.findFirstOrThrow();
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const at = (iso: string) => new Date(`${iso}T06:00:00Z`);

describe("POST /api/v1/webhooks/viva", () => {
  const TX = "997ab1e3-e6ce-45c9-970d-4d902f27ce71";

  it("marks a donation PAID once Viva confirms the transaction, and stores the event", async () => {
    const { app, donate, vivaKnows, webhook, paid } = setup();
    const { ref, orderCode } = await donate();
    vivaKnows(TX, { orderCode, merchantReference: ref });

    const res = await webhook(1796, TX, orderCode);

    expect(res.status).toBe(200);
    const donation = await donationByRef(ref);
    expect(donation).toMatchObject({ status: "PAID", providerTransactionId: TX, paidAt: PAID_ON, subscriptionId: null });
    expect(donation.paymentEvents).toHaveLength(1);
    expect(donation.paymentEvents[0]).toMatchObject({
      providerOrderCode: orderCode,
      eventType: "1796",
      providerTransactionId: TX,
      processedAt: PAID_ON,
    });
    expect(JSON.stringify(donation.paymentEvents[0]?.payload)).not.toContain("maria@example.com");
    expect(paid).toEqual([
      {
        donationId: donation.id,
        ref,
        type: "ONE_OFF",
        amountCents: 2000,
        currency: "EUR",
        paidAt: PAID_ON,
        locale: "el",
        donor: { fullName: "Maria Papadopoulou", email: "maria@example.com" },
        renewal: false,
        subscription: null,
      },
    ]);

    const status = await request(app).get(`/api/v1/donations/${ref}/status`);
    expect(status.body.status).toBe("PAID");
  });

  it("stores a repeated event once and does not ask Viva again", async () => {
    const { donate, vivaKnows, webhook, paid, provider } = setup();
    const { ref, orderCode } = await donate();
    vivaKnows(TX, { orderCode, merchantReference: ref });

    const responses = [await webhook(1796, TX, orderCode), await webhook(1796, TX, orderCode)];
    const concurrent = await Promise.all([webhook(1796, TX, orderCode), webhook(1796, TX, orderCode)]);

    expect([...responses, ...concurrent].map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await db.prisma.paymentEvent.count()).toBe(1);
    expect(paid).toHaveLength(1);
    expect(provider.transactionLookups).toBe(1);
  });

  it("rejects an event Viva does not know, or that names another order, and changes nothing", async () => {
    const { donate, vivaKnows, webhook } = setup();
    const { ref, orderCode } = await donate();
    vivaKnows(TX, { orderCode: "1111111111111111", merchantReference: ref });

    for (const res of [await webhook(1796, "ffffffff-0000-4000-8000-000000000000", orderCode), await webhook(1796, TX, orderCode)]) {
      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("INVALID_EVENT");
    }
    expect((await donationByRef(ref)).status).toBe("PENDING");
    expect(await db.prisma.paymentEvent.count()).toBe(0);
  });

  it("rejects a body that is not a Viva event", async () => {
    const { app } = setup();

    for (const body of [{ EventTypeId: 1796 }, { EventTypeId: 1796, EventData: { OrderCode: 1234567890123456 } }, []]) {
      const res = await request(app).post("/api/v1/webhooks/viva").send(body);
      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
    const notJson = await request(app).post("/api/v1/webhooks/viva").set("Content-Type", "application/json").send("{");
    expect(notJson.status).toBe(400);
  });

  it("acknowledges other event types without doing anything", async () => {
    const { app, provider } = setup();

    const res = await request(app).post("/api/v1/webhooks/viva").send({ EventTypeId: 1797, EventData: {} });

    expect(res.status).toBe(200);
    expect(provider.transactionLookups).toBe(0);
  });

  it("answers 500 while Viva is unreachable, so Viva retries, and succeeds on the retry", async () => {
    const { donate, vivaKnows, webhook, provider } = setup();
    const { ref, orderCode } = await donate();
    vivaKnows(TX, { orderCode, merchantReference: ref });
    provider.transactionLookupError = new TypeError("fetch failed");

    const first = await webhook(1796, TX, orderCode);
    expect(first.status).toBe(500);
    expectSchema("Error", first.body);
    expect(first.body.error.code).toBe("PROVIDER_ERROR");
    expect(await db.prisma.paymentEvent.count()).toBe(0);

    provider.transactionLookupError = null;
    expect((await webhook(1796, TX, orderCode)).status).toBe(200);
    expect((await donationByRef(ref)).status).toBe("PAID");
  });

  it("does not mark PAID when Viva reports another amount, currency or status, but keeps the event", async () => {
    const { donate, vivaKnows, webhook, paid } = setup();
    const cases: Partial<ProviderTransaction>[] = [{ amountCents: 500 }, { currency: "USD" }, { status: "OTHER" }];
    for (const [i, fields] of cases.entries()) {
      const { ref, orderCode } = await donate();
      const transactionId = `bbbbbbbb-0000-4000-8000-00000000000${i}`;
      vivaKnows(transactionId, { orderCode, merchantReference: ref, ...fields });

      expect((await webhook(1796, transactionId, orderCode)).status).toBe(200);

      const donation = await donationByRef(ref);
      expect(donation.status).toBe("PENDING");
      expect(donation.paymentEvents).toHaveLength(1);
      expect(paid).toHaveLength(0);
    }
  });

  it("ignores a genuine transaction that is not one of our donations", async () => {
    const { webhook, vivaKnows } = setup();
    vivaKnows(TX, { orderCode: "5555555555555555", merchantReference: "Invoice 42" });

    expect((await webhook(1796, TX, "5555555555555555")).status).toBe(200);
    expect(await db.prisma.paymentEvent.count()).toBe(0);
  });

  it("marks PAID even after the donor came back through the failure URL", async () => {
    const { app, donate, vivaKnows, webhook } = setup();
    const { ref, orderCode } = await donate();
    await request(app).post("/api/v1/payments/return").send({ orderCode, result: "failure" });
    expect((await donationByRef(ref)).status).toBe("CANCELLED");
    vivaKnows(TX, { orderCode, merchantReference: ref });

    await webhook(1796, TX, orderCode);

    expect((await donationByRef(ref)).status).toBe("PAID");
  });

  it("records a failed attempt, lets a later payment win, and never undoes PAID", async () => {
    const { donate, vivaKnows, webhook } = setup();
    const { ref, orderCode } = await donate();
    const declined = "cccccccc-0000-4000-8000-000000000001";
    const paidTx = "cccccccc-0000-4000-8000-000000000002";
    const declinedLater = "cccccccc-0000-4000-8000-000000000003";
    vivaKnows(declined, { orderCode, merchantReference: ref, status: "FAILED" });
    vivaKnows(paidTx, { orderCode, merchantReference: ref });
    vivaKnows(declinedLater, { orderCode, merchantReference: ref, status: "FAILED" });

    await webhook(1798, declined, orderCode);
    expect((await donationByRef(ref)).status).toBe("FAILED");

    await webhook(1796, paidTx, orderCode);
    expect((await donationByRef(ref)).status).toBe("PAID");

    await webhook(1798, declinedLater, orderCode);
    const donation = await donationByRef(ref);
    expect(donation).toMatchObject({ status: "PAID", providerTransactionId: paidTx });
    expect(donation.paymentEvents).toHaveLength(3);
  });

  it("keeps a donor's CANCELLED when a failure arrives", async () => {
    const { app, donate, vivaKnows, webhook } = setup();
    const { ref, orderCode } = await donate();
    await request(app).post("/api/v1/payments/return").send({ orderCode, result: "failure" });
    vivaKnows(TX, { orderCode, merchantReference: ref, status: "FAILED" });

    expect((await webhook(1798, TX, orderCode)).status).toBe(200);
    expect((await donationByRef(ref)).status).toBe("CANCELLED");
  });

  it("starts a subscription with the first monthly payment", async () => {
    const { paidDonation, paid } = setup();

    const { ref, transactionId } = await paidDonation("MONTHLY");

    const subscription = await onlySubscription();
    expect(subscription).toMatchObject({
      amountCents: 2000,
      currency: "EUR",
      billingInterval: "monthly",
      status: "active",
      initialTransactionId: transactionId,
      // Paid on 31 January: billed on the last day of shorter months.
      nextChargeOn: day("2026-02-28"),
      cancelledAt: null,
    });
    expect((await donationByRef(ref)).subscriptionId).toBe(subscription.id);

    const token = paid[0]?.subscription?.cancelToken;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(subscription.cancelTokenHash).toBe(hashCancelToken(token!));
    expect(subscription.cancelTokenHash).not.toContain(token!);
    expect(paid[0]).toMatchObject({ type: "MONTHLY", renewal: false, subscription: { id: subscription.id, nextChargeOn: day("2026-02-28") } });
  });
});

describe("GET /api/v1/webhooks/viva", () => {
  it("returns the verification key from Viva", async () => {
    const { app } = setup();

    const res = await request(app).get("/api/v1/webhooks/viva");

    expect(res.status).toBe(200);
    expectSchema("VivaWebhookKey", res.body);
    expect(res.body).toEqual({ Key: "B3248222FDCD1885AEAFE51CCC1B5607F00903F6" });
  });

  it("answers 500 when the key cannot be fetched", async () => {
    const { app, provider } = setup();
    provider.webhookKeyError = new Error("down");

    const res = await request(app).get("/api/v1/webhooks/viva");

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("PROVIDER_ERROR");
  });
});

describe("renewals", () => {
  /** A monthly donation paid on 31 January 2026, so due on 28 February. */
  async function monthly() {
    const s = setup();
    const first = await s.paidDonation("MONTHLY");
    const subscription = await onlySubscription();
    s.paid.length = 0;
    return { ...s, first, subscription };
  }

  const renewals = (subscriptionId: string) =>
    db.prisma.donation.findMany({
      where: { subscriptionId, providerOrderCode: { startsWith: "renewal:" } },
      orderBy: { createdAt: "asc" },
    });

  it("charges nothing before the billing day", async () => {
    const { subscriptions, provider } = await monthly();

    expect(await subscriptions.runRenewals(at("2026-02-27"))).toEqual({ expired: 0, paid: 0, declined: 0, unknown: 0, stopped: false });
    expect(provider.charges).toHaveLength(0);
  });

  it("charges a due subscription once, from the first transaction, and moves it to next month", async () => {
    const { subscriptions, provider, first, subscription, paid } = await monthly();

    const summary = await subscriptions.runRenewals(at("2026-02-28"));
    const again = await subscriptions.runRenewals(new Date("2026-02-28T22:00:00Z"));

    expect(summary.paid).toBe(1);
    expect(again.paid).toBe(0);
    expect(provider.charges).toEqual([
      { initialTransactionId: first.transactionId, amountCents: 2000, ref: expect.stringMatching(/^d_lifecycle/), locale: "el" },
    ]);
    const [renewal] = await renewals(subscription.id);
    expect(renewal).toMatchObject({
      publicRef: provider.charges[0]?.ref,
      status: "PAID",
      type: "MONTHLY",
      amountCents: 2000,
      locale: "el",
      providerOrderCode: `renewal:${subscription.id}:2026-02-28`,
      providerTransactionId: "00000000-0000-4000-9000-000000000001",
      paidAt: at("2026-02-28"),
    });
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-31"));
    expect(paid).toEqual([
      expect.objectContaining({
        ref: renewal?.publicRef,
        paidAt: at("2026-02-28"),
        locale: "el",
        donor: { fullName: "Maria Papadopoulou", email: "maria@example.com" },
        renewal: true,
        subscription: { id: subscription.id, nextChargeOn: day("2026-03-31"), cancelToken: null },
      }),
    ]);
  });

  it("retries a declined charge after 3 and 7 days, then stops the subscription", async () => {
    const { subscriptions, provider, subscription } = await monthly();
    const decline = { outcome: "DECLINED" as const, transactionId: null, reason: "Insufficient funds" };
    provider.chargeReplies.push(decline, decline, decline);

    expect((await subscriptions.runRenewals(at("2026-02-28"))).declined).toBe(1);
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-03"));

    await subscriptions.runRenewals(at("2026-03-02"));
    expect(provider.charges).toHaveLength(1);

    await subscriptions.runRenewals(at("2026-03-03"));
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-07"));

    await subscriptions.runRenewals(at("2026-03-07"));
    expect(await onlySubscription()).toMatchObject({ status: "failed", nextChargeOn: null });

    await subscriptions.runRenewals(at("2026-03-31"));
    expect(provider.charges).toHaveLength(3);
    expect((await renewals(subscription.id)).map((d) => d.status)).toEqual(["FAILED", "FAILED", "FAILED"]);
  });

  it("goes back to the normal billing day when a retry succeeds", async () => {
    const { subscriptions, provider, subscription } = await monthly();
    provider.chargeReplies.push({ outcome: "DECLINED", transactionId: "dddddddd-0000-4000-8000-000000000001", reason: "Do not honour" });

    await subscriptions.runRenewals(at("2026-02-28"));
    await subscriptions.runRenewals(at("2026-03-03"));

    expect((await renewals(subscription.id)).map((d) => d.status)).toEqual(["FAILED", "PAID"]);
    expect(await onlySubscription()).toMatchObject({ status: "active", nextChargeOn: day("2026-03-31") });

    // The count of declines starts again after a payment.
    provider.chargeReplies.push({ outcome: "DECLINED", transactionId: null, reason: "x" }, { outcome: "DECLINED", transactionId: null, reason: "x" });
    await subscriptions.runRenewals(at("2026-03-31"));
    await subscriptions.runRenewals(at("2026-04-03"));
    expect(await onlySubscription()).toMatchObject({ status: "active", nextChargeOn: day("2026-04-07") });
  });

  it("waits for the webhook when the outcome of a charge is unknown", async () => {
    const { subscriptions, provider, subscription, vivaKnows, webhook, paid, clock } = await monthly();
    provider.chargeReplies.push(new Error("The operation was aborted due to timeout"));

    expect((await subscriptions.runRenewals(at("2026-02-28"))).unknown).toBe(1);
    const [pending] = await renewals(subscription.id);
    expect(pending?.status).toBe("PENDING");

    // The next day nothing is charged while the result is unknown.
    await subscriptions.runRenewals(at("2026-03-01"));
    expect(provider.charges).toHaveLength(1);

    // Viva's webhook for the charge names our ref; its order code is not ours.
    const tx = "eeeeeeee-0000-4000-8000-000000000001";
    vivaKnows(tx, { orderCode: "7777777777777777", merchantReference: pending!.publicRef });
    clock.now = new Date("2026-03-01T12:00:00Z");
    expect((await webhook(1796, tx, "7777777777777777")).status).toBe(200);

    expect((await renewals(subscription.id))[0]).toMatchObject({ status: "PAID", providerTransactionId: tx });
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-31"));
    expect(paid).toHaveLength(1);
  });

  it("treats a charge with no result after 48 hours as declined", async () => {
    const { subscriptions, provider, subscription } = await monthly();
    provider.chargeReplies.push(new Error("socket hang up"));

    await subscriptions.runRenewals(at("2026-02-28"));
    const summary = await subscriptions.runRenewals(new Date("2026-03-02T06:00:01Z"));

    expect(summary.expired).toBe(1);
    expect((await renewals(subscription.id)).map((d) => d.status)).toEqual(["FAILED"]);
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-05"));
  });

  it("does not repeat a renewal the job already recorded when its webhook arrives", async () => {
    const { subscriptions, provider, subscription, vivaKnows, webhook, paid } = await monthly();
    await subscriptions.runRenewals(at("2026-02-28"));
    const [renewal] = await renewals(subscription.id);
    vivaKnows(renewal!.providerTransactionId!, { orderCode: "7777777777777777", merchantReference: renewal!.publicRef });

    expect((await webhook(1796, renewal!.providerTransactionId!, "7777777777777777")).status).toBe(200);

    expect(paid).toHaveLength(1);
    expect(provider.charges).toHaveLength(1);
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-03-31"));
  });

  it("stops the run and charges nothing when Viva refuses our credentials", async () => {
    const { subscriptions, provider, subscription } = await monthly();
    provider.chargeReplies.push(new ChargeNotSentError("Charging a monthly donation failed with HTTP 401."));

    const summary = await subscriptions.runRenewals(at("2026-02-28"));

    expect(summary.stopped).toBe(true);
    expect(await renewals(subscription.id)).toHaveLength(0);
    expect((await onlySubscription()).nextChargeOn).toEqual(day("2026-02-28"));

    // Fixed an hour later: the same day's run charges it.
    expect((await subscriptions.runRenewals(new Date("2026-02-28T07:00:00Z"))).paid).toBe(1);
  });

  it("does not charge a cancelled subscription", async () => {
    const { subscriptions, provider, repo, subscription } = await monthly();
    await repo.cancelSubscription(subscription.cancelTokenHash!, at("2026-02-10"));

    await subscriptions.runRenewals(at("2026-02-28"));

    expect(provider.charges).toHaveLength(0);
  });
});

describe("a monthly donation stopped by staff", () => {
  it("is not charged again, and the donor's cancel link still works", async () => {
    const { app, paidDonation, paid, subscriptions, provider } = setup();
    await paidDonation("MONTHLY");
    const { id } = await onlySubscription();

    expect(await new PrismaAdminRepository(db.prisma).cancelSubscription(id, at("2026-02-10"))).toBe(true);
    await subscriptions.runRenewals(at("2026-02-28"));
    await subscriptions.runRenewals(at("2026-03-31"));

    expect(provider.charges).toHaveLength(0);
    const token = paid[0]!.subscription!.cancelToken!;
    const res = await request(app).post("/api/v1/subscriptions/cancel").send({ token });
    expect(res.body).toMatchObject({ status: "CANCELLED", cancelledAt: at("2026-02-10").toISOString() });
  });
});

describe("POST /api/v1/subscriptions/cancel", () => {
  it("cancels with the token from the cancel link, and again returns the first time", async () => {
    const { app, paidDonation, paid, subscriptions, provider } = setup();
    await paidDonation("MONTHLY");
    const token = paid[0]!.subscription!.cancelToken!;

    const res = await request(app).post("/api/v1/subscriptions/cancel").send({ token });
    const again = await request(app).post("/api/v1/subscriptions/cancel").send({ token });

    expect(res.status).toBe(200);
    expectSchema("SubscriptionCancelled", res.body);
    expect(res.body.status).toBe("CANCELLED");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(again.body).toEqual(res.body);
    expect(await onlySubscription()).toMatchObject({ status: "cancelled", nextChargeOn: null, cancelledAt: new Date(res.body.cancelledAt) });

    await subscriptions.runRenewals(at("2026-02-28"));
    expect(provider.charges).toHaveLength(0);
  });

  it("returns 404 for an unknown token", async () => {
    const { app } = setup();

    const res = await request(app).post("/api/v1/subscriptions/cancel").send({ token: "x".repeat(43) });

    expect(res.status).toBe(404);
    expectSchema("Error", res.body);
  });

  it.each([
    ["no token", {}],
    ["short token", { token: "abc" }],
    ["long token", { token: "x".repeat(129) }],
    ["numeric token", { token: 12345 }],
    ["extra field", { token: "x".repeat(43), email: "maria@example.com" }],
  ])("rejects %s", async (_name, body) => {
    const { app } = setup();

    const res = await request(app).post("/api/v1/subscriptions/cancel").send(body);

    expect(res.status).toBe(400);
    expectSchema("Error", res.body);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
