import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { errorHandler } from "../../src/http/errors.js";
import { createRequireRole } from "../../src/middleware/require-role.js";
import { MANAGER_ONLY, STAFF_ROLES } from "../../src/modules/auth/roles.js";
import { signSession } from "../../src/modules/auth/session.js";
import {
  MANAGER_ID,
  MemoryUserStore,
  REPORTER_ID,
  TEST_SECRET,
  testConfig,
} from "../helpers/auth.js";
import { publicTestDeps } from "../helpers/fakes.js";

let store: MemoryUserStore;
let managerCookie: string;
let reporterCookie: string;

beforeAll(async () => {
  store = await MemoryUserStore.create();
  managerCookie = `wl_session=${signSession({ userId: MANAGER_ID, role: "MANAGER" }, TEST_SECRET)}`;
  reporterCookie = `wl_session=${signSession({ userId: REPORTER_ID, role: "REPORTER" }, TEST_SECRET)}`;
});

describe("requireRole", () => {
  function appWithRoutes() {
    const requireRole = createRequireRole({
      users: store,
      jwtSecret: TEST_SECRET,
    });
    const app = express();
    app.use(cookieParser());
    app.get("/manager-only", requireRole(MANAGER_ONLY), (req, res) => {
      res.json({ user: req.user });
    });
    app.get("/staff", requireRole(STAFF_ROLES), (req, res) => {
      res.json({ user: req.user });
    });
    app.use(errorHandler);
    return app;
  }

  it("lets a manager into a manager-only endpoint and exposes req.user", async () => {
    const res = await request(appWithRoutes())
      .get("/manager-only")
      .set("Cookie", managerCookie);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: MANAGER_ID,
      email: "manager@welead.org",
      role: "MANAGER",
    });
  });

  it("answers 403 FORBIDDEN to a reporter on a manager-only endpoint", async () => {
    const res = await request(appWithRoutes())
      .get("/manager-only")
      .set("Cookie", reporterCookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: "Your role cannot access this page.",
      },
    });
  });

  it("answers 401 UNAUTHORIZED without a session", async () => {
    const res = await request(appWithRoutes()).get("/manager-only");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("lets both roles into a staff endpoint", async () => {
    for (const cookie of [managerCookie, reporterCookie]) {
      const res = await request(appWithRoutes())
        .get("/staff")
        .set("Cookie", cookie);
      expect(res.status).toBe(200);
    }
  });
});

describe("area guards in the app", () => {
  const app = () =>
    createApp({ config: testConfig, users: store, ...publicTestDeps().deps });

  it.each([
    ["/api/v1/admin/donations", undefined, 401],
    ["/api/v1/admin/donations", "reporter", 403],
    ["/api/v1/admin/donations", "manager", 200],
    ["/api/v1/admin/opt-ins/export", "reporter", 403],
    ["/api/v1/reports/totals", undefined, 401],
    ["/api/v1/reports/totals", "reporter", 404],
    ["/api/v1/reports/totals", "manager", 404],
  ] as const)("GET %s as %s → %i", async (path, who, status) => {
    let req = request(app()).get(path);
    if (who === "manager") req = req.set("Cookie", managerCookie);
    if (who === "reporter") req = req.set("Cookie", reporterCookie);
    const res = await req;
    expect(res.status).toBe(status);
  });

  it("keeps public endpoints open", async () => {
    const res = await request(app()).get("/api/v1/health");
    expect(res.status).toBe(200);
  });
});
