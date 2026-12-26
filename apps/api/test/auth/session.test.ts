import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { loadConfig } from "../../src/config.js";
import {
  SESSION_TTL_SECONDS,
  sessionCookieOptions,
  signSession,
  verifySession,
} from "../../src/modules/auth/session.js";
import { MANAGER_ID, TEST_SECRET } from "../helpers/auth.js";

describe("session tokens", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("round-trips the user id and role", () => {
    const token = signSession({ userId: MANAGER_ID, role: "MANAGER" }, TEST_SECRET);
    expect(verifySession(token, TEST_SECRET)).toEqual({ userId: MANAGER_ID, role: "MANAGER" });
  });

  it("rejects a token signed with another secret", () => {
    const token = signSession({ userId: MANAGER_ID, role: "MANAGER" }, "x".repeat(40));
    expect(verifySession(token, TEST_SECRET)).toBeNull();
  });

  it("rejects a token whose payload was edited", () => {
    const token = signSession({ userId: MANAGER_ID, role: "REPORTER" }, TEST_SECRET);
    const [header, , signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ role: "MANAGER", sub: MANAGER_ID, iss: "welead-api", aud: "welead-staff" }),
    ).toString("base64url");
    expect(verifySession(`${header}.${forged}.${signature}`, TEST_SECRET)).toBeNull();
  });

  it("rejects an unsigned (alg=none) token", () => {
    const token = jwt.sign({ role: "MANAGER" }, "", {
      algorithm: "none",
      subject: MANAGER_ID,
      issuer: "welead-api",
      audience: "welead-staff",
    });
    expect(verifySession(token, TEST_SECRET)).toBeNull();
  });

  it("rejects a token with an unknown role", () => {
    const token = jwt.sign({ role: "ADMIN" }, TEST_SECRET, {
      subject: MANAGER_ID,
      issuer: "welead-api",
      audience: "welead-staff",
    });
    expect(verifySession(token, TEST_SECRET)).toBeNull();
  });

  it("expires after 8 hours", () => {
    vi.useFakeTimers();
    const token = signSession({ userId: MANAGER_ID, role: "MANAGER" }, TEST_SECRET);
    vi.advanceTimersByTime((SESSION_TTL_SECONDS - 60) * 1000);
    expect(verifySession(token, TEST_SECRET)).not.toBeNull();
    vi.advanceTimersByTime(120 * 1000);
    expect(verifySession(token, TEST_SECRET)).toBeNull();
  });

  it("uses HttpOnly, SameSite=Strict, Path=/api cookies for 8 hours", () => {
    expect(sessionCookieOptions(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/api",
      maxAge: 8 * 60 * 60 * 1000,
    });
  });
});

describe("loadConfig", () => {
  it("refuses to start without a strong JWT_SECRET", () => {
    expect(() => loadConfig({})).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ JWT_SECRET: "short" })).toThrow(/JWT_SECRET/);
  });

  it("sends Secure cookies unless COOKIE_SECURE=false", () => {
    expect(loadConfig({ JWT_SECRET: TEST_SECRET }).auth.cookieSecure).toBe(true);
    expect(loadConfig({ JWT_SECRET: TEST_SECRET, COOKIE_SECURE: "false" }).auth.cookieSecure).toBe(
      false,
    );
  });

  describe("with NODE_ENV=production", () => {
    const production = {
      NODE_ENV: "production",
      JWT_SECRET: TEST_SECRET,
      TRUST_PROXY: "1",
      PAYMENT_PROVIDER: "viva",
      VIVA_CLIENT_ID: "id",
      VIVA_CLIENT_SECRET: "secret",
      VIVA_SOURCE_CODE: "1234",
      VIVA_MERCHANT_ID: "merchant",
      VIVA_API_KEY: "key",
      SMTP_HOST: "smtp.example.test",
      MAIL_FROM: "WE LEAD <donations@example.test>",
      WELEAD_NOTIFY_EMAIL: "team@example.test",
      CANCEL_PAGE_URL: "https://donate.example.test/donation/cancel",
    };

    it("starts with real settings", () => {
      expect(loadConfig(production)).toMatchObject({ production: true, trustProxy: 1, auth: { cookieSecure: true } });
      expect(loadConfig({ ...production, TRUST_PROXY: "0" }).trustProxy).toBe(0);
    });

    it.each([
      ["the JWT_SECRET published in .env.example", { JWT_SECRET: "local-dev-only-secret-change-me-0123456789" }, /JWT_SECRET/],
      ["cookies without Secure", { COOKIE_SECURE: "false" }, /COOKIE_SECURE/],
      ["no TRUST_PROXY", { TRUST_PROXY: "" }, /TRUST_PROXY/],
      ["a TRUST_PROXY that is not a number", { TRUST_PROXY: "true" }, /TRUST_PROXY/],
    ])("refuses %s", (_name, change, message) => {
      expect(() => loadConfig({ ...production, ...change })).toThrow(message);
    });
  });

  it("recognises the development secret that is really in the repository", () => {
    const published = readFileSync(new URL("../../../../.env.example", import.meta.url), "utf8");
    const secret = /^JWT_SECRET=(.+)$/m.exec(published)![1]!.trim();
    expect(() => loadConfig({ NODE_ENV: "production", JWT_SECRET: secret })).toThrow(/published development secret/);
    expect(readFileSync(new URL("../../../../docker-compose.yml", import.meta.url), "utf8")).toContain(secret);
  });
});
