import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { signSession } from "../../src/modules/auth/session.js";
import {
  INACTIVE_ID,
  MANAGER_ID,
  MemoryUserStore,
  PASSWORD,
  REPORTER_ID,
  TEST_SECRET,
  testConfig,
} from "../helpers/auth.js";
import { publicTestDeps } from "../helpers/fakes.js";

let store: MemoryUserStore;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  store = await MemoryUserStore.create();
});

beforeEach(() => {
  // A fresh app per test also resets the in-memory rate limit counters.
  app = createApp({ config: testConfig, users: store, ...publicTestDeps().deps });
});

function sessionCookie(userId: string, role: "MANAGER" | "REPORTER") {
  return `wl_session=${signSession({ userId, role }, TEST_SECRET)}`;
}

async function login(email: string, password = PASSWORD) {
  return request(app).post("/api/v1/auth/login").send({ email, password });
}

describe("POST /api/v1/auth/login", () => {
  it("logs a manager in and sets the session cookie", async () => {
    const res = await login("manager@welead.org");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: MANAGER_ID, email: "manager@welead.org", role: "MANAGER" });
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(/^wl_session=[\w-]+\.[\w-]+\.[\w-]+;/);
    expect(cookie).toContain("Max-Age=28800");
    expect(cookie).toContain("Path=/api");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(store.logins).toContain(MANAGER_ID);
  });

  it("never returns the password hash", async () => {
    const res = await login("reporter@welead.org");
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash/);
  });

  it("matches the e-mail case-insensitively", async () => {
    const res = await login("  Manager@WeLead.org ");
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("MANAGER");
  });

  it.each([
    ["a wrong password", "manager@welead.org", "wrong-password"],
    ["an unknown e-mail", "nobody@welead.org", PASSWORD],
    ["a deactivated account", "former@welead.org", PASSWORD],
  ])("answers 401 with the same message for %s", async (_case, email, password) => {
    const res = await login(email, password);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: { code: "UNAUTHORIZED", message: "Wrong e-mail or password." },
    });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("answers 400 VALIDATION_ERROR for an invalid body", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      "email",
      "password",
    ]);
  });

  it("rejects unknown fields, as LoginRequest has additionalProperties: false", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "manager@welead.org", password: PASSWORD, role: "MANAGER" });
    expect(res.status).toBe(400);
  });

  it("answers 400 for malformed JSON", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/v1/auth/me", () => {
  it("answers 401 without a session", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: "UNAUTHORIZED", message: "Please log in." } });
  });

  it("returns the user for the cookie set at login", async () => {
    const loginRes = await login("reporter@welead.org");
    // The cookie is Secure, so a cookie jar would not send it over the test's plain HTTP.
    const cookie = (loginRes.headers["set-cookie"]?.[0] ?? "").split(";")[0];
    const res = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: REPORTER_ID, email: "reporter@welead.org", role: "REPORTER" });
  });

  it("answers 401 for a tampered cookie", async () => {
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${sessionCookie(MANAGER_ID, "MANAGER")}x`);
    expect(res.status).toBe(401);
  });

  it("answers 401 once the account is deactivated, even with a valid token", async () => {
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", sessionCookie(INACTIVE_ID, "MANAGER"));
    expect(res.status).toBe(401);
  });

  it("uses the role stored in the database, not the one in the token", async () => {
    // A reporter's token that claims MANAGER (e.g. issued before a role change).
    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", sessionCookie(REPORTER_ID, "MANAGER"));
    expect(res.body.role).toBe("REPORTER");
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("clears the session cookie", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", sessionCookie(MANAGER_ID, "MANAGER"));
    expect(res.status).toBe(204);
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(/^wl_session=;/);
    expect(cookie).toContain("Path=/api");
    expect(cookie).toContain("Expires=Thu, 01 Jan 1970");
  });

  it("answers 401 without a session", async () => {
    const res = await request(app).post("/api/v1/auth/logout");
    expect(res.status).toBe(401);
  });
});
