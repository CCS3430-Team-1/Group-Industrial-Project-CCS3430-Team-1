import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { signSession } from "../src/modules/auth/session.js";
import { MemoryUserStore, REPORTER_ID, TEST_SECRET, testConfig } from "./helpers/auth.js";
import { publicTestDeps } from "./helpers/fakes.js";
import { spec } from "./helpers/openapi.js";

/**
 * Walks every endpoint in openapi.yaml, so a new one cannot be added without
 * a role, or made public, unnoticed ("donations are private, with no public
 * donor list", docs/privacy.md).
 */

interface Operation {
  security?: unknown[];
  "x-roles"?: string[];
}

const METHODS = ["get", "post", "put", "patch", "delete"] as const;

const operations = Object.entries(spec.paths).flatMap(([path, item]) =>
  METHODS.filter((method) => method in item).map((method) => ({
    name: `${method.toUpperCase()} ${path}`,
    method,
    url: `/api/v1${path.replace("{ref}", "d_8fK2xQ9mLp3T").replace("{id}", "33333333-3333-4333-8333-333333333333")}`,
    operation: item[method] as Operation,
  })),
);
const staffOnly = operations.filter(({ operation }) => operation["x-roles"]);
const managerOnly = staffOnly.filter(({ operation }) => !operation["x-roles"]!.includes("REPORTER"));

let store: MemoryUserStore;
beforeAll(async () => {
  store = await MemoryUserStore.create();
});
const buildApp = (donationRateLimit?: { windowMs: number; perIp: number }) => {
  const { deps, ...fakes } = publicTestDeps();
  return { app: createApp({ config: testConfig, users: store, ...deps, donationRateLimit }), ...fakes };
};

const donation = { amountCents: 2000, type: "ONE_OFF", fullName: "Maria Papadopoulou", email: "maria@example.com" };

describe("every endpoint in the contract", () => {
  it("is public only if it is on this list", () => {
    const open = operations.filter(({ operation }) => !operation["x-roles"]).map(({ name }) => name);
    expect(open.sort()).toEqual([
      "GET /content",
      "GET /donations/{ref}/status",
      "GET /health",
      "GET /webhooks/viva",
      "POST /auth/login",
      "POST /donations",
      "POST /payments/return",
      "POST /subscriptions/cancel",
      "POST /webhooks/viva",
    ]);
  });

  it.each(staffOnly)("$name needs a login", async ({ method, url }) => {
    expect((await request(buildApp().app)[method](url)).status).toBe(401);
  });

  it.each(managerOnly)("$name refuses reporters", async ({ method, url }) => {
    const cookie = `wl_session=${signSession({ userId: REPORTER_ID, role: "REPORTER" }, TEST_SECRET)}`;
    expect((await request(buildApp().app)[method](url).set("Cookie", cookie)).status).toBe(403);
  });
});

describe("public replies", () => {
  it("never contain the donor's name or e-mail", async () => {
    const { app, provider } = buildApp();
    const created = await request(app).post("/api/v1/donations").send(donation);
    expect(created.status).toBe(201);
    const orderCode = new URL(created.body.checkoutUrl).searchParams.get("ref");
    const replies = [
      created,
      await request(app).get(`/api/v1/donations/${created.body.ref}/status`),
      await request(app).post("/api/v1/payments/return").send({ orderCode, result: "success" }),
    ];
    expect(provider.requests).toHaveLength(1);
    for (const reply of replies) {
      expect(reply.status).toBeLessThan(300);
      expect(reply.text).not.toMatch(/maria/i);
    }
  });

  it("carry the security headers, errors included", async () => {
    for (const path of ["/api/v1/health", "/api/v1/no-such-page"]) {
      const { headers } = await request(buildApp().app).get(path);
      expect(headers).toMatchObject({
        "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
      });
      expect(headers).not.toHaveProperty("x-powered-by");
    }
  });
});

describe("limit on new donations", () => {
  it("answers 429 with Retry-After, saves nothing more and leaves other endpoints alone", async () => {
    const { app, donationRepo, provider } = buildApp({ windowMs: 60_000, perIp: 2 });
    for (let i = 0; i < 2; i++) {
      expect((await request(app).post("/api/v1/donations").send(donation)).status).toBe(201);
    }

    const blocked = await request(app).post("/api/v1/donations").send(donation);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(donationRepo.donations).toHaveLength(2);
    expect(provider.requests).toHaveLength(2);
    expect((await request(app).get("/api/v1/content")).status).toBe(200);
  });
});
