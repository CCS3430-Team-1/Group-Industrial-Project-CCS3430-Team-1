import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";

const donation = {
  amountCents: 2000,
  type: "MONTHLY",
  fullName: "Maria Papadopoulou",
  email: "maria@example.com",
};

/** App with one PENDING donation; the fake provider gave it order code 1234567890123456. */
async function withPendingDonation() {
  const built = buildTestApp();
  const created = await request(built.app).post("/api/v1/donations").send(donation);
  expect(created.status).toBe(201);
  return { ...built, ref: created.body.ref as string, orderCode: "1234567890123456" };
}

const postReturn = (app: ReturnType<typeof buildTestApp>["app"], body: unknown) =>
  request(app).post("/api/v1/payments/return").send(body as object);

describe("POST /api/v1/payments/return", () => {
  it("marks a pending donation CANCELLED when the donor comes back through the failure URL", async () => {
    const { app, donationRepo, ref, orderCode } = await withPendingDonation();

    const res = await postReturn(app, { orderCode, result: "failure" });

    expect(res.status).toBe(200);
    expectSchema("DonationStatusView", res.body);
    expect(res.body).toEqual({ ref, status: "CANCELLED", type: "MONTHLY", amountCents: 2000, currency: "EUR" });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(donationRepo.donations[0]?.status).toBe("CANCELLED");

    const status = await request(app).get(`/api/v1/donations/${ref}/status`);
    expect(status.body.status).toBe("CANCELLED");
  });

  it("leaves the donation PENDING on success, for the webhook to confirm", async () => {
    const { app, donationRepo, ref, orderCode } = await withPendingDonation();

    const res = await postReturn(app, { orderCode, result: "success" });

    expect(res.status).toBe(200);
    expectSchema("DonationStatusView", res.body);
    expect(res.body).toMatchObject({ ref, status: "PENDING" });
    expect(donationRepo.donations[0]?.status).toBe("PENDING");
  });

  it("never cancels a donation that is already final", async () => {
    for (const final of ["PAID", "FAILED"] as const) {
      const { app, donationRepo, orderCode } = await withPendingDonation();
      donationRepo.donations[0]!.status = final;

      const res = await postReturn(app, { orderCode, result: "failure" });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe(final);
      expect(donationRepo.donations[0]?.status).toBe(final);
    }
  });

  it("is harmless when repeated", async () => {
    const { app, orderCode } = await withPendingDonation();

    await postReturn(app, { orderCode, result: "failure" });
    const again = await postReturn(app, { orderCode, result: "failure" });
    const thenSuccess = await postReturn(app, { orderCode, result: "success" });

    expect(again.body.status).toBe("CANCELLED");
    expect(thenSuccess.body.status).toBe("CANCELLED");
  });

  it("only touches the donation with that order code", async () => {
    const { app, donationRepo } = await withPendingDonation();
    await request(app).post("/api/v1/donations").send({ ...donation, type: "ONE_OFF" });

    await postReturn(app, { orderCode: "1234567890123457", result: "failure" });

    expect(donationRepo.donations.map((d) => d.status)).toEqual(["PENDING", "CANCELLED"]);
  });

  it("returns 404 for an unknown order code", async () => {
    const { app } = await withPendingDonation();

    const res = await postReturn(app, { orderCode: "9999999999999999", result: "failure" });

    expect(res.status).toBe(404);
    expectSchema("Error", res.body);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  describe("validation", () => {
    const cases: [string, Record<string, unknown>, string][] = [
      ["missing order code", { result: "failure" }, "orderCode"],
      ["order code with letters", { orderCode: "12345abc90123456", result: "failure" }, "orderCode"],
      ["placeholder order code", { orderCode: "pending:d_testref000001", result: "failure" }, "orderCode"],
      ["order code too short", { orderCode: "123456789", result: "failure" }, "orderCode"],
      ["order code as a number", { orderCode: 1234567890123456, result: "failure" }, "orderCode"],
      ["missing result", { orderCode: "1234567890123456" }, "result"],
      ["unknown result", { orderCode: "1234567890123456", result: "cancel" }, "result"],
      ["unknown field", { orderCode: "1234567890123456", result: "failure", t: "abc" }, "t"],
    ];

    it.each(cases)("rejects %s", async (_name, body, field) => {
      const { app, donationRepo } = await withPendingDonation();

      const res = await postReturn(app, body);

      expect(res.status).toBe(400);
      expectSchema("Error", res.body);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details.map((d: { field?: string }) => d.field)).toContain(field);
      expect(donationRepo.donations[0]?.status).toBe("PENDING");
    });
  });
});
