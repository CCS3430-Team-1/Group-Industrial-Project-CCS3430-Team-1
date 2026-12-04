import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});
