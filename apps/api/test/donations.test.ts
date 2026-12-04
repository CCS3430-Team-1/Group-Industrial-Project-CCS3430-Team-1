import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";

const valid = {
  amountCents: 2000,
  type: "ONE_OFF",
  fullName: "Maria Papadopoulou",
  email: "maria@example.com",
};

const post = (app: ReturnType<typeof buildTestApp>["app"], body: unknown) =>
  request(app).post("/api/v1/donations").send(body as object);

describe("POST /api/v1/donations", () => {
  it("creates a pending one-off donation and returns the checkout", async () => {
    const { app, donationRepo, provider } = buildTestApp();

    const res = await post(app, valid);

    expect(res.status).toBe(201);
    expectSchema("DonationCheckout", res.body);
    expect(res.body).toEqual({
      ref: "d_testref000001",
      status: "PENDING",
      checkoutUrl: "https://demo.vivapayments.com/web/checkout?ref=1234567890123456",
    });
    expect(res.headers["cache-control"]).toBe("no-store");

    expect(donationRepo.donations).toHaveLength(1);
    expect(donationRepo.donations[0]).toMatchObject({
      publicRef: "d_testref000001",
      amountCents: 2000,
      currency: "EUR",
      type: "ONE_OFF",
      status: "PENDING",
      locale: "en",
      providerOrderCode: "1234567890123456",
    });
    expect(donationRepo.donors.get("maria@example.com")).toEqual({
      fullName: "Maria Papadopoulou",
      email: "maria@example.com",
      newsletterOptIn: false,
      consentTextVersion: null,
    });
    expect(provider.requests).toEqual([
      { ref: "d_testref000001", amountCents: 2000, type: "ONE_OFF", fullName: "Maria Papadopoulou", email: "maria@example.com", locale: "en" },
    ]);
  });

  it("accepts a monthly donation with newsletter opt-in and Greek locale", async () => {
    const { app, donationRepo } = buildTestApp();

    const res = await post(app, { ...valid, type: "MONTHLY", newsletterOptIn: true, locale: "el" });

    expect(res.status).toBe(201);
    expect(donationRepo.donations[0]).toMatchObject({ type: "MONTHLY", locale: "el" });
    expect(donationRepo.donors.get("maria@example.com")).toMatchObject({
      newsletterOptIn: true,
      consentTextVersion: "v1.0",
    });
  });

  it("accepts the amount limits, 5 and 10,000 EUR", async () => {
    const { app } = buildTestApp();
    expect((await post(app, { ...valid, amountCents: 500 })).status).toBe(201);
    expect((await post(app, { ...valid, amountCents: 1_000_000 })).status).toBe(201);
  });

  it("trims the name and e-mail before saving", async () => {
    const { app, donationRepo } = buildTestApp();

    await post(app, { ...valid, fullName: "  Maria Papadopoulou ", email: " maria@example.com " });

    expect(donationRepo.donors.get("maria@example.com")).toMatchObject({
      fullName: "Maria Papadopoulou",
      email: "maria@example.com",
    });
  });

  it("keeps one donor per e-mail, ignoring case, and never withdraws an opt-in", async () => {
    const { app, donationRepo } = buildTestApp();

    await post(app, { ...valid, newsletterOptIn: true });
    await post(app, { ...valid, email: "MARIA@example.com", fullName: "Maria P.", newsletterOptIn: false });

    expect(donationRepo.donations).toHaveLength(2);
    expect(donationRepo.donors.size).toBe(1);
    expect(donationRepo.donors.get("maria@example.com")).toMatchObject({ fullName: "Maria P.", newsletterOptIn: true });
  });

  describe("validation", () => {
    const cases: [string, Record<string, unknown>, string, string][] = [
      ["amount below 5 EUR", { amountCents: 499 }, "amountCents", "Must be between 500 and 1000000."],
      ["amount above 10,000 EUR", { amountCents: 1_000_001 }, "amountCents", "Must be between 500 and 1000000."],
      ["amount with fractions of a cent", { amountCents: 2000.5 }, "amountCents", "Must be a whole number of euro cents."],
      ["amount as a string", { amountCents: "2000" }, "amountCents", "Must be a number of euro cents."],
      ["missing amount", { amountCents: undefined }, "amountCents", "Required."],
      ["unknown type", { type: "WEEKLY" }, "type", "Must be one of ONE_OFF, MONTHLY."],
      ["missing type", { type: undefined }, "type", "Required."],
      ["one-letter name", { fullName: "M" }, "fullName", "Must be at least 2 characters."],
      ["blank name", { fullName: "   " }, "fullName", "Must be at least 2 characters."],
      ["name over 120 characters", { fullName: "M".repeat(121) }, "fullName", "Must be at most 120 characters."],
      ["missing name", { fullName: undefined }, "fullName", "Required."],
      ["invalid e-mail", { email: "maria.example.com" }, "email", "Must be a valid e-mail address."],
      ["e-mail over 254 characters", { email: `${"m".repeat(64)}@${"a".repeat(186)}.com` }, "email", "Must be at most 254 characters."],
      ["missing e-mail", { email: undefined }, "email", "Required."],
      ["opt-in as a string", { newsletterOptIn: "yes" }, "newsletterOptIn", "Must be true or false."],
      ["unsupported locale", { locale: "fr" }, "locale", "Must be one of en, el."],
      ["unknown field", { iban: "GR00" }, "iban", "Unknown field."],
    ];

    it.each(cases)("rejects %s", async (_name, change, field, message) => {
      const { app, donationRepo, provider } = buildTestApp();

      const res = await post(app, { ...valid, ...change });

      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details).toContainEqual({ field, message });
      expect(donationRepo.donations).toHaveLength(0);
      expect(provider.requests).toHaveLength(0);
    });

    it("reports every invalid field at once", async () => {
      const { app } = buildTestApp();

      const res = await post(app, { amountCents: 1, type: "X", fullName: "", email: "nope" });

      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(
        ["amountCents", "email", "fullName", "type"],
      );
    });

    it("rejects a body that is not valid JSON", async () => {
      const { app } = buildTestApp();

      const res = await request(app).post("/api/v1/donations").set("Content-Type", "application/json").send("{amountCents:");

      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("rejects a body that is not a JSON object", async () => {
      const { app } = buildTestApp();
      expect((await post(app, [valid])).status).toBe(400);
      expect((await request(app).post("/api/v1/donations").send("amountCents=2000")).status).toBe(400);
    });
  });

  it("returns 502 and keeps the donation PENDING when the payment provider fails", async () => {
    const { app, donationRepo, provider } = buildTestApp();
    provider.failWith = new Error("connect ECONNREFUSED");

    const res = await post(app, valid);

    expect(res.status).toBe(502);
    expectSchema("Error", res.body);
    expect(res.body.error).toEqual({
      code: "PROVIDER_ERROR",
      message: "The payment service is not available. Please try again.",
    });
    expect(donationRepo.donations).toHaveLength(1);
    expect(donationRepo.donations[0]).toMatchObject({ status: "PENDING", providerOrderCode: "pending:d_testref000001" });
  });
});

describe("GET /api/v1/donations/{ref}/status", () => {
  it("returns the status without personal data", async () => {
    const { app } = buildTestApp();
    const { body: created } = await post(app, { ...valid, type: "MONTHLY" });

    const res = await request(app).get(`/api/v1/donations/${created.ref}/status`);

    expect(res.status).toBe(200);
    expectSchema("DonationStatusView", res.body);
    expect(res.body).toEqual({ ref: created.ref, status: "PENDING", type: "MONTHLY", amountCents: 2000, currency: "EUR" });
  });

  it("returns 404 for an unknown or malformed ref", async () => {
    const { app } = buildTestApp();
    for (const ref of ["d_doesnotexist00", "short", "has%20space%20in%20it"]) {
      const res = await request(app).get(`/api/v1/donations/${ref}/status`);
      expect(res.status).toBe(404);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
  });
});

describe("unknown routes and health", () => {
  it("answers unknown routes with the contract's 404 shape", async () => {
    const { app } = buildTestApp();
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expectSchema("Error", res.body);
  });

  it("reports health", async () => {
    expect((await request(buildTestApp().app).get("/api/v1/health")).body).toEqual({ status: "ok" });
    const down = await request(buildTestApp({ databaseUp: false }).app).get("/api/v1/health");
    expect(down.status).toBe(503);
    expectSchema("Error", down.body);
  });
});
