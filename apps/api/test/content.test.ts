import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp, seedContentRows } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";

describe("GET /api/v1/content", () => {
  it("returns the English page content by default", async () => {
    const { app } = buildTestApp();

    const res = await request(app).get("/api/v1/content");

    expect(res.status).toBe(200);
    expectSchema("PageContent", res.body);
    expect(res.body).toEqual({
      locale: "en",
      whyDonate: "Your donation funds free tech training for women.",
      impactNumbers: [
        { value: "3 in 4", label: "bootcamp graduates secured tech roles" },
        { value: "9,500+", label: "people in our online community" },
      ],
      iban: "GR0801406610661002002033847",
      accountHolder: "WE LEAD NON PROFIT CIVIL COMPANY",
      updatedAt: "2026-12-02T09:30:00.000Z",
    });
    expect(res.headers["cache-control"]).toBe("public, max-age=60");
  });

  it("returns Greek content and falls back to English per block", async () => {
    const { app } = buildTestApp();

    const res = await request(app).get("/api/v1/content?locale=el");

    expect(res.status).toBe(200);
    expectSchema("PageContent", res.body);
    expect(res.body.locale).toBe("el");
    expect(res.body.whyDonate).toBe("Η δωρεά σας χρηματοδοτεί δωρεάν εκπαίδευση.");
    expect(res.body.accountHolder).toBe("WE LEAD ΑΣΤΙΚΗ ΜΗ ΚΕΡΔΟΣΚΟΠΙΚΗ ΕΤΑΙΡΕΙΑ");
    // No Greek impact numbers in the fixture: the English ones are used.
    expect(res.body.impactNumbers[0]).toEqual({ value: "3 in 4", label: "bootcamp graduates secured tech roles" });
  });

  it("falls back to English when the Greek block has an unexpected shape", async () => {
    const rows = seedContentRows().map((r) =>
      r.key === "whyDonate" && r.locale === "el" ? { ...r, value: "not an object" } : r,
    );
    const res = await request(buildTestApp({ contentRows: rows }).app).get("/api/v1/content?locale=el");
    expect(res.status).toBe(200);
    expect(res.body.whyDonate).toBe("Your donation funds free tech training for women.");
  });

  it("rejects an unsupported locale", async () => {
    const res = await request(buildTestApp().app).get("/api/v1/content?locale=fr");
    expect(res.status).toBe(400);
    expectSchema("Error", res.body);
    expect(res.body.error.details).toEqual([{ field: "locale", message: "Must be one of en, el." }]);
  });

  it("returns 500 without internals when a block is missing in every language", async () => {
    const rows = seedContentRows().filter((r) => r.key !== "iban");
    const res = await request(buildTestApp({ contentRows: rows }).app).get("/api/v1/content");
    expect(res.status).toBe(500);
    expectSchema("Error", res.body);
    expect(res.body.error).toEqual({ code: "INTERNAL_ERROR", message: "Something went wrong." });
  });
});
