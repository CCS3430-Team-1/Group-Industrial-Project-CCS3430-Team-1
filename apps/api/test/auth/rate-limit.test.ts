import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { MemoryUserStore, PASSWORD, testConfig } from "../helpers/auth.js";
import { publicTestDeps } from "../helpers/fakes.js";

let store: MemoryUserStore;

beforeAll(async () => {
  store = await MemoryUserStore.create();
});

function appWithLimits(perIp: number, perEmail: number) {
  return createApp({
    config: testConfig,
    users: store,
    ...publicTestDeps().deps,
    loginRateLimit: { windowMs: 60_000, perIp, perEmail },
  });
}

const attempt = (app: ReturnType<typeof createApp>, email: string, password = "wrong-password") =>
  request(app).post("/api/v1/auth/login").send({ email, password });

describe("login rate limiting", () => {
  it("blocks an e-mail after too many failed attempts, with 429 and Retry-After", async () => {
    const app = appWithLimits(100, 3);
    for (let i = 0; i < 3; i++) {
      expect((await attempt(app, "manager@welead.org")).status).toBe(401);
    }

    const blocked = await attempt(app, "manager@welead.org");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." },
    });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);

    // Even the right password is refused until the window passes.
    expect((await attempt(app, "manager@welead.org", PASSWORD)).status).toBe(429);
  });

  it("counts the e-mail regardless of letter case", async () => {
    const app = appWithLimits(100, 2);
    await attempt(app, "manager@welead.org");
    await attempt(app, "MANAGER@welead.org");
    expect((await attempt(app, "Manager@WeLead.org")).status).toBe(429);
  });

  it("does not count successful logins", async () => {
    const app = appWithLimits(100, 2);
    for (let i = 0; i < 5; i++) {
      expect((await attempt(app, "reporter@welead.org", PASSWORD)).status).toBe(200);
    }
  });

  it("blocks an IP that tries many different e-mails", async () => {
    const app = appWithLimits(3, 100);
    for (let i = 0; i < 3; i++) {
      expect((await attempt(app, `guess${i}@welead.org`)).status).toBe(401);
    }
    expect((await attempt(app, "manager@welead.org", PASSWORD)).status).toBe(429);
  });

  it("does not limit other endpoints", async () => {
    const app = appWithLimits(1, 1);
    await attempt(app, "manager@welead.org");
    for (let i = 0; i < 3; i++) {
      expect((await request(app).get("/api/v1/health")).status).toBe(200);
    }
  });
});
