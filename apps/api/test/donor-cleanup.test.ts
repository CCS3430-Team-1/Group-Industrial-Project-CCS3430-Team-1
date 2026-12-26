import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";
import { startDonorCleanupScheduler } from "../src/jobs/donor-cleanup-scheduler.js";
import { DonorCleanup } from "../src/modules/donors/donor-cleanup.js";
import { PrismaReportRepository } from "../src/modules/reports/reports.repository.js";
import { TEST_SECRET } from "./helpers/auth.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";

/** The retention rules of docs/privacy.md, on real PostgreSQL (PGlite). */

const NOW = new Date("2032-03-10T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

let db: TestDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
});
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.reset();
});

const cleanUp = (now = NOW) => new DonorCleanup(prisma, () => now).run();

interface Attempt {
  status: "PAID" | "PENDING" | "FAILED" | "CANCELLED";
  at: Date;
}

/** A donor who first came on the day of their first attempt. Donations get the refs `<name>-0`, `<name>-1`... */
async function addDonor(name: string, attempts: Attempt[], { newsletter = false, createdAt = attempts[0]?.at ?? NOW } = {}) {
  const donor = await prisma.donor.create({
    data: {
      fullName: `Donor ${name}`,
      email: `${name}@example.com`,
      newsletterOptIn: newsletter,
      optInAt: newsletter ? createdAt : null,
      consentTextVersion: newsletter ? "v1.0" : null,
      createdAt,
    },
  });
  for (const [i, { status, at }] of attempts.entries()) {
    const donation = await prisma.donation.create({
      data: {
        publicRef: `${name}-${i}`,
        donorId: donor.id,
        amountCents: 2000,
        currency: "EUR",
        type: "ONE_OFF",
        status,
        providerOrderCode: `order-${name}-${i}`,
        providerTransactionId: `transaction-${name}-${i}`,
        createdAt: at,
        paidAt: status === "PAID" ? at : null,
      },
    });
    await prisma.paymentEvent.create({
      data: {
        donationId: donation.id,
        providerOrderCode: `order-${name}-${i}`,
        eventType: "1796",
        providerTransactionId: `transaction-${name}-${i}`,
        payload: { MerchantTrns: `${name}-${i}` },
      },
    });
  }
  return donor.id;
}

const names = async () => (await prisma.donor.findMany({ orderBy: { fullName: "asc" } })).map((d) => d.fullName);

describe("donors who never paid", () => {
  it("deletes them with their attempts and payment messages, 90 days after the last attempt", async () => {
    await addDonor("old", [
      { status: "CANCELLED", at: daysAgo(200) },
      { status: "FAILED", at: daysAgo(91) },
    ]);
    await addDonor("recent", [
      { status: "FAILED", at: daysAgo(200) },
      { status: "PENDING", at: daysAgo(89) },
    ]);

    await expect(cleanUp()).resolves.toEqual({ deleted: 1, anonymised: 0 });

    expect(await names()).toEqual(["Donor recent"]);
    expect((await prisma.donation.findMany()).map((d) => d.publicRef).sort()).toEqual(["recent-0", "recent-1"]);
    expect(await prisma.paymentEvent.count()).toBe(2);
  });

  it("deletes them even with the newsletter box ticked: the list never had them", async () => {
    await addDonor("ticked", [{ status: "FAILED", at: daysAgo(120) }], { newsletter: true });
    await expect(cleanUp()).resolves.toEqual({ deleted: 1, anonymised: 0 });
  });

  it("keeps a donor whose first attempt is just being saved", async () => {
    await addDonor("new", [], { createdAt: daysAgo(0) });
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 0 });
  });

  it("keeps every attempt of a donor who has paid", async () => {
    await addDonor("paid", [
      { status: "FAILED", at: daysAgo(300) },
      { status: "PAID", at: daysAgo(299) },
    ]);
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 0 });
    expect(await prisma.donation.count()).toBe(2);
  });
});

describe("donors whose last payment is long ago", () => {
  it("makes them anonymous and keeps the amounts and dates", async () => {
    const paidAt = new Date("2026-06-15T10:00:00Z");
    const id = await addDonor("maria", [{ status: "PAID", at: paidAt }]);
    const reports = new PrismaReportRepository(prisma);
    const before = await reports.monthlyFigures({});
    expect(before).toHaveLength(1);

    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 1 });

    expect(await prisma.donor.findUniqueOrThrow({ where: { id } })).toMatchObject({
      fullName: "Deleted donor",
      email: `deleted-${id}@example.invalid`,
    });
    const donation = await prisma.donation.findFirstOrThrow();
    expect(donation).toMatchObject({
      publicRef: "maria-0",
      amountCents: 2000,
      status: "PAID",
      paidAt,
      createdAt: paidAt,
      providerTransactionId: null,
      providerOrderCode: `deleted:${donation.id}`,
    });
    expect(await prisma.paymentEvent.count()).toBe(0);
    expect(await reports.monthlyFigures({})).toEqual(before);

    // The next day there is nothing left to do.
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 0 });
  });

  it("waits for the end of the fifth full year, in Greek time", async () => {
    // 1 January 2027, 00:30 in Greece: this one belongs to the accounts of 2027.
    await addDonor("newyear", [{ status: "PAID", at: new Date("2026-12-31T22:30:00Z") }]);
    await addDonor("eve", [{ status: "PAID", at: new Date("2026-12-31T21:30:00Z") }]);

    // 2026 + 5 years ends on 31 December 2031 at 22:00 UTC.
    await expect(cleanUp(new Date("2031-12-31T21:59:00Z"))).resolves.toEqual({ deleted: 0, anonymised: 0 });
    await expect(cleanUp(new Date("2031-12-31T22:01:00Z"))).resolves.toEqual({ deleted: 0, anonymised: 1 });
    expect(await names()).toEqual(["Deleted donor", "Donor newyear"]);
    await expect(cleanUp(new Date("2032-12-31T22:01:00Z"))).resolves.toEqual({ deleted: 0, anonymised: 1 });
  });

  it("counts from the last payment, not from a later attempt that failed", async () => {
    await addDonor("failed", [
      { status: "PAID", at: new Date("2024-05-01T10:00:00Z") },
      { status: "FAILED", at: new Date("2030-05-01T10:00:00Z") },
    ]);
    await addDonor("again", [
      { status: "PAID", at: new Date("2024-05-01T10:00:00Z") },
      { status: "PAID", at: new Date("2030-05-01T10:00:00Z") },
    ]);
    await addDonor("trying", [
      { status: "PAID", at: new Date("2024-05-01T10:00:00Z") },
      { status: "PENDING", at: daysAgo(1) },
    ]);

    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 1 });
    expect(await names()).toEqual(["Deleted donor", "Donor again", "Donor trying"]);
  });

  it("keeps donors who get the newsletter until they leave it", async () => {
    const id = await addDonor("reader", [{ status: "PAID", at: new Date("2020-05-01T10:00:00Z") }], { newsletter: true });
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 0 });

    await prisma.donor.update({ where: { id }, data: { newsletterOptIn: false } });
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 1 });
    expect(await prisma.donor.findUniqueOrThrow({ where: { id } })).toMatchObject({ optInAt: null, consentTextVersion: null });
  });

  it("keeps donors with a running monthly donation, and clears the provider's code once it has stopped", async () => {
    const paidAt = new Date("2020-05-01T10:00:00Z");
    const donorId = await addDonor("monthly", [{ status: "PAID", at: paidAt }]);
    const { id } = await prisma.subscription.create({
      data: { donorId, amountCents: 2000, currency: "EUR", billingInterval: "monthly", status: "active", initialTransactionId: "t", nextChargeOn: NOW },
    });
    const renewalCode = `renewal:${id}:2020-06-01`;
    await prisma.donation.create({
      data: { publicRef: "renewal", donorId, subscriptionId: id, amountCents: 2000, currency: "EUR", type: "MONTHLY", status: "PAID", providerOrderCode: renewalCode, providerTransactionId: "t2", createdAt: paidAt, paidAt },
    });
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 0 });

    await prisma.subscription.update({ where: { id }, data: { status: "cancelled", cancelledAt: NOW, nextChargeOn: null } });
    await expect(cleanUp()).resolves.toEqual({ deleted: 0, anonymised: 1 });
    expect((await prisma.subscription.findUniqueOrThrow({ where: { id } })).initialTransactionId).toBeNull();
    expect(await prisma.donation.findUniqueOrThrow({ where: { publicRef: "renewal" } })).toMatchObject({
      providerOrderCode: renewalCode,
      providerTransactionId: null,
    });
  });
});

describe("startDonorCleanupScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("runs after start-up and then every day, and logs only counts", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const run = vi
      .fn()
      .mockResolvedValueOnce({ deleted: 2, anonymised: 1 })
      .mockResolvedValue({ deleted: 0, anonymised: 0 });
    const scheduler = startDonorCleanupScheduler({ run } as unknown as DonorCleanup);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(log.mock.calls).toEqual([["Donor clean-up: 2 deleted, 1 made anonymous."]]);

    scheduler.stop();
    await vi.advanceTimersByTimeAsync(3 * 24 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("is on unless DONOR_CLEANUP_ENABLED=false", () => {
    const env = { JWT_SECRET: TEST_SECRET };
    expect(loadConfig(env).donorCleanupEnabled).toBe(true);
    expect(loadConfig({ ...env, DONOR_CLEANUP_ENABLED: "false" }).donorCleanupEnabled).toBe(false);
  });
});
