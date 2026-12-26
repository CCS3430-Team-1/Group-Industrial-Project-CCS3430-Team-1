import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { signSession } from "../src/modules/auth/session.js";
import { PrismaReportRepository } from "../src/modules/reports/reports.repository.js";
import { ReportService } from "../src/modules/reports/reports.service.js";
import { MANAGER_ID, MemoryUserStore, REPORTER_ID, TEST_SECRET, testConfig } from "./helpers/auth.js";
import { publicTestDeps } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";

/** The reporting endpoints through the whole app, on real PostgreSQL (PGlite, in process). */

const REPORTS = "/api/v1/reports";
const cookies = {
  MANAGER: `wl_session=${signSession({ userId: MANAGER_ID, role: "MANAGER" }, TEST_SECRET)}`,
  REPORTER: `wl_session=${signSession({ userId: REPORTER_ID, role: "REPORTER" }, TEST_SECRET)}`,
};

let db: TestDatabase;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = await startTestDatabase();
  app = createApp({
    config: testConfig,
    users: await MemoryUserStore.create(),
    ...publicTestDeps().deps,
    reports: new ReportService(new PrismaReportRepository(db.prisma)),
  });
});

afterAll(async () => {
  await db?.close();
});

const get = (path: string) => request(app).get(`${REPORTS}${path}`).set("Cookie", cookies.REPORTER);

/** Paid: Oct 20.00 one-off, Nov 5.00 monthly + 10.01 one-off, none in Dec, Jan 5.00 monthly. */
async function seedDonations() {
  const donor = await db.prisma.donor.create({ data: { fullName: "Maria Papadopoulou", email: "maria@example.com" } });
  const rows: [type: string, status: string, amountCents: number, createdAt: string, paidAt: string | null][] = [
    ["ONE_OFF", "PAID", 2000, "2026-10-31T23:58:00Z", "2026-10-31T23:59:59.999Z"],
    // Created in October, paid in November: counts for November.
    ["MONTHLY", "PAID", 500, "2026-10-31T23:59:00Z", "2026-11-01T00:00:00Z"],
    ["ONE_OFF", "PAID", 1001, "2026-11-30T23:59:00Z", "2026-11-30T23:59:59.999Z"],
    ["MONTHLY", "PAID", 500, "2027-01-15T10:00:00Z", "2027-01-15T10:00:00Z"],
    ["ONE_OFF", "PENDING", 90_000, "2026-11-10T10:00:00Z", null],
    ["ONE_OFF", "FAILED", 90_000, "2026-11-10T10:00:00Z", null],
    ["MONTHLY", "CANCELLED", 90_000, "2026-11-10T10:00:00Z", null],
  ];
  for (const [i, [type, status, amountCents, createdAt, paidAt]] of rows.entries()) {
    await db.prisma.donation.create({
      data: { publicRef: `d_report00000${i}`, donorId: donor.id, currency: "EUR", providerOrderCode: `order-${i}`, type, status, amountCents, createdAt, paidAt },
    });
  }
}

const ENDPOINTS = ["/totals", "/monthly-trend", "/split", "/export"];

describe("access", () => {
  it.each(ENDPOINTS)("GET %s is for managers and reporters, and never cached", async (path) => {
    expect((await request(app).get(REPORTS + path)).status).toBe(401);
    for (const cookie of Object.values(cookies)) {
      const res = await request(app).get(REPORTS + path).set("Cookie", cookie);
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toBe("no-store");
    }
  });

  it.each(["post", "put", "patch", "delete"] as const)("nothing can be changed with %s", async (method) => {
    for (const path of ENDPOINTS) {
      expect((await request(app)[method](REPORTS + path).set("Cookie", cookies.REPORTER)).status).toBe(404);
    }
  });
});

describe("without donations", () => {
  beforeAll(() => db.reset());

  it("answers zeros and empty lists", async () => {
    const totals = await get("/totals");
    expectSchema("Totals", totals.body);
    expect(totals.body).toEqual({ totalAmountCents: 0, donationCount: 0, averageAmountCents: 0 });
    expect((await get("/monthly-trend")).body).toEqual({ months: [] });
    expect((await get("/split")).body).toEqual({ oneOff: { count: 0, amountCents: 0 }, monthly: { count: 0, amountCents: 0 } });
    expect((await get("/export")).text).toBe("\uFEFFmonth,oneOffCount,oneOffAmountCents,monthlyCount,monthlyAmountCents\r\n");
  });
});

describe("with donations", () => {
  beforeAll(async () => {
    await db.reset();
    await seedDonations();
  });

  it("totals only paid donations, with a rounded average", async () => {
    const { body } = await get("/totals");
    expectSchema("Totals", body);
    // 4001 / 4 = 1000.25
    expect(body).toEqual({ totalAmountCents: 4001, donationCount: 4, averageAmountCents: 1000 });
  });

  it.each([
    ["from=2026-11-01&to=2026-11-30", { from: "2026-11-01", to: "2026-11-30", totalAmountCents: 1501, donationCount: 2, averageAmountCents: 751 }],
    ["to=2026-10-31", { to: "2026-10-31", totalAmountCents: 2000, donationCount: 1, averageAmountCents: 2000 }],
    ["from=2027-01-01", { from: "2027-01-01", totalAmountCents: 500, donationCount: 1, averageAmountCents: 500 }],
    ["from=2026-12-01&to=2026-12-31", { from: "2026-12-01", to: "2026-12-31", totalAmountCents: 0, donationCount: 0, averageAmountCents: 0 }],
  ])("totals for %s, both days included, by payment date", async (query, expected) => {
    const { body } = await get(`/totals?${query}`);
    expectSchema("Totals", body);
    expect(body).toEqual(expected);
  });

  it("lists every month from the first to the last, over the new year, quiet ones with zeros", async () => {
    const { body } = await get("/monthly-trend");
    expectSchema("MonthlyTrend", body);
    expect(body.months).toEqual([
      { month: "2026-10", amountCents: 2000, count: 1 },
      { month: "2026-11", amountCents: 1501, count: 2 },
      { month: "2026-12", amountCents: 0, count: 0 },
      { month: "2027-01", amountCents: 500, count: 1 },
    ]);
  });

  it("splits one-off and monthly donations", async () => {
    const { body } = await get("/split");
    expectSchema("Split", body);
    expect(body).toEqual({ oneOff: { count: 2, amountCents: 3001 }, monthly: { count: 2, amountCents: 1000 } });
    expect((await get("/split?to=2026-10-31")).body.monthly).toEqual({ count: 0, amountCents: 0 });
  });

  it("exports the monthly figures as CSV, without donor data", async () => {
    const res = await get("/export?from=2026-11-01");
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="monthly-report-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.text).toBe(
      "\uFEFFmonth,oneOffCount,oneOffAmountCents,monthlyCount,monthlyAmountCents\r\n" +
        "2026-11,1,1001,1,500\r\n2026-12,0,0,0,0\r\n2027-01,0,0,1,500\r\n",
    );
  });

  it.each(ENDPOINTS)("GET %s rejects bad dates", async (path) => {
    for (const [query, field] of [["from=2026-13-01", "from"], ["to=soon", "to"], ["from=2026-12-01&to=2026-11-30", "to"]]) {
      const res = await get(`${path}?${query}`);
      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([field]);
    }
  });

  it("agrees with itself: totals, trend and split add up to the same", async () => {
    const [totals, trend, split] = await Promise.all(["/totals", "/monthly-trend", "/split"].map(async (p) => (await get(p)).body));
    const trendSum = trend.months.reduce((s: number, m: { amountCents: number }) => s + m.amountCents, 0);
    expect(trendSum).toBe(totals.totalAmountCents);
    expect(split.oneOff.amountCents + split.monthly.amountCents).toBe(totals.totalAmountCents);
    expect(split.oneOff.count + split.monthly.count).toBe(totals.donationCount);
  });
});
