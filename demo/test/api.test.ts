import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectSchema, spec } from "../../apps/api/test/helpers/openapi.js";
import { answer, DEMO_PASSWORD, ROUTES } from "../src/api.js";
import { findOrder, settle } from "../src/payments.js";
import { startAgain, withData } from "../src/store.js";

const ORIGIN = "https://demo.example";
const saved = new Map<string, string>();
vi.stubGlobal("window", { location: { origin: ORIGIN } });
vi.stubGlobal("localStorage", {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => saved.set(key, value),
  removeItem: (key: string) => saved.delete(key),
});

async function call(method: string, path: string, body?: unknown) {
  const res = await answer(new Request(`${ORIGIN}/api/v1${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }));
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, body: res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : null };
}
const signIn = (role: "manager" | "reporter") => call("POST", "/auth/login", { email: `${role}@welead.org`, password: DEMO_PASSWORD });

const DONATION = { amountCents: 1500, type: "MONTHLY", fullName: "Test Donor", email: "test@example.com", newsletterOptIn: true, locale: "en" };

/** Donates and finishes on the pretend payment page. */
async function donate(outcome: "paid" | "declined" | "cancel", fields: object = {}) {
  const created = await call("POST", "/donations", { ...DONATION, ...fields });
  expect(created.status).toBe(201);
  expectSchema("DonationCheckout", created.body);
  const checkout = new URL(created.body.checkoutUrl);
  expect(checkout.href).toMatch(/^https:\/\/demo\.example\/demo\/checkout\/\?ref=\d{16}$/);
  const orderCode = checkout.searchParams.get("ref")!;
  if (outcome !== "cancel") await withData((data) => settle(data, findOrder(data, orderCode)!, outcome));
  const back = await call("POST", "/payments/return", { orderCode, result: outcome === "paid" ? "success" : "failure" });
  expectSchema("DonationStatusView", back.body);
  return back.body as { ref: string; status: string };
}

beforeEach(() => startAgain());

it("answers every endpoint of the contract, except Viva's webhook", () => {
  const contract = Object.entries(spec.paths).flatMap(([path, item]) =>
    ["get", "post", "put", "patch", "delete"].filter((method) => method in item).map((method) => `${method.toUpperCase()} ${path}`),
  );
  expect([...ROUTES].sort()).toEqual(contract.filter((route) => !route.endsWith("/webhooks/viva")).sort());
});

describe("donation site", () => {
  it("shows the page content, with a bank account that is not real", async () => {
    for (const locale of ["en", "el"]) {
      const { body } = await call("GET", `/content?locale=${locale}`);
      expectSchema("PageContent", body);
      expect(body).toMatchObject({ iban: "GR1601101250000000012300695", accountHolder: "DEMO ACCOUNT, DO NOT USE" });
    }
  });

  it.each([
    ["paid", "PAID", 2],
    ["declined", "FAILED", 0],
    ["cancel", "CANCELLED", 0],
  ] as const)("a donation that is %s", async (outcome, status, emails) => {
    const donation = await donate(outcome);
    expect(donation.status).toBe(status);
    expect((await call("GET", `/donations/${donation.ref}/status`)).body.status).toBe(status);
    expect(await withData((data) => data.emails.length)).toBe(emails);
  });

  it("stops a monthly donation with the link in the e-mail", async () => {
    await donate("paid");
    const html = await withData((data) => data.emails.at(-1)!.html);
    const token = /https:\/\/demo\.example\/demo\/donation\/cancel\?token=([\w-]+)/.exec(html)![1];
    const first = await call("POST", "/subscriptions/cancel", { token });
    expectSchema("SubscriptionCancelled", first.body);
    expect((await call("POST", "/subscriptions/cancel", { token })).body).toEqual(first.body);
    expect((await call("POST", "/subscriptions/cancel", { token: "x".repeat(43) })).status).toBe(404);
  });

  it("refuses a form with mistakes, like the API", async () => {
    const { status, body } = await call("POST", "/donations", { ...DONATION, amountCents: 1, email: "no" });
    expect(status).toBe(400);
    expectSchema("Error", body);
    expect(body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(["amountCents", "email"]);
  });
});

describe("staff site", () => {
  it("needs a login, and keeps donors from reporters", async () => {
    expect((await call("GET", "/auth/me")).status).toBe(401);
    expect((await call("POST", "/auth/login", { email: "manager@welead.org", password: "wrong" })).status).toBe(401);
    expectSchema("User", (await signIn("reporter")).body);
    expect((await call("GET", "/admin/donations")).status).toBe(403);
    expect((await call("GET", "/reports/totals")).status).toBe(200);
    expect((await call("POST", "/auth/logout")).status).toBe(204);
    expect((await call("GET", "/reports/totals")).status).toBe(401);
  });

  it("lists, searches and exports donations", async () => {
    await donate("paid");
    await signIn("manager");
    const all = await call("GET", "/admin/donations?pageSize=10");
    expectSchema("DonationPage", all.body);
    expect(all.body.items).toHaveLength(10);
    expect(all.body.items[0]).toMatchObject({ fullName: "Test Donor", status: "PAID" });
    expect((await call("GET", "/admin/donations?q=TEST@&type=MONTHLY&status=PAID")).body.total).toBe(1);
    expect((await call("GET", "/admin/donations?q=test@&to=2020-01-01")).body.total).toBe(0);
    const file = await call("GET", "/admin/donations/export?q=test@");
    expect(file.headers.get("content-disposition")).toMatch(/filename="donations-\d{4}-\d\d-\d\d\.csv"/);
    expect(file.text.trim().split("\r\n")).toHaveLength(2);
  });

  it("takes somebody off the newsletter list", async () => {
    await donate("paid");
    await signIn("manager");
    const list = async () => (await call("GET", "/admin/opt-ins?q=test@")).body;
    expectSchema("OptInPage", await list());
    expect((await list()).total).toBe(1);
    expect((await call("POST", "/admin/opt-ins/withdraw", { email: "TEST@example.com" })).status).toBe(204);
    expect((await list()).total).toBe(0);
  });

  it("stops a monthly donation", async () => {
    await donate("paid");
    await signIn("manager");
    const list = async () => (await call("GET", "/admin/subscriptions")).body;
    const before = await list();
    expectSchema("AdminSubscriptionPage", before);
    expect(before.total).toBe(4);
    expect(before.items[0]).toMatchObject({ fullName: "Test Donor", amountCents: 1500 });
    for (let i = 0; i < 2; i++) {
      expect((await call("POST", `/admin/subscriptions/${before.items[0].id}/cancel`)).status).toBe(204);
    }
    expect((await list()).total).toBe(3);
    expect((await call("POST", "/admin/subscriptions/1/cancel")).status).toBe(400);
    expect((await call("POST", `/admin/subscriptions/${crypto.randomUUID()}/cancel`)).status).toBe(404);
  });

  it("changes the content of one language on the donation site", async () => {
    await signIn("manager");
    const { body: content } = await call("GET", "/admin/content?locale=en");
    const changed = await call("PUT", "/admin/content", { ...content, whyDonate: "Changed." });
    expectSchema("PageContent", changed.body);
    expect((await call("GET", "/content?locale=en")).body.whyDonate).toBe("Changed.");
    expect((await call("GET", "/content?locale=el")).body.whyDonate).not.toBe("Changed.");
  });

  it("counts a new donation in the reports", async () => {
    await signIn("reporter");
    const total = async () => (await call("GET", "/reports/totals")).body;
    const before = await total();
    expectSchema("Totals", before);
    expect(before.donationCount).toBeGreaterThan(50);
    await donate("paid");
    expect((await total()).totalAmountCents).toBe(before.totalAmountCents + 1500);
    expectSchema("MonthlyTrend", (await call("GET", "/reports/monthly-trend")).body);
    expectSchema("Split", (await call("GET", "/reports/split")).body);
    expect((await call("GET", "/reports/export")).text).not.toContain("@");
  });
});
